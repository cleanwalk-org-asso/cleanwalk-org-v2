import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_UPLOAD_BYTES } from "../src/app.js";
import { buildTestApp, createUser, loginAsAdmin, loginAsUser, resetState, type App } from "./helpers.js";

/** A multipart/form-data body with an optional folder field and a file. */
function multipart(file: Buffer | null, folder?: string, contentType = "image/png") {
  const boundary = "----cleanwalk-test";
  const parts: Buffer[] = [];
  if (folder !== undefined) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="folder"\r\n\r\n${folder}\r\n`));
  }
  if (file) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="photo.png"\r\nContent-Type: ${contentType}\r\n\r\n`));
    parts.push(file, Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

describe("POST /upload/image", () => {
  let app: App;
  let png: Buffer;
  let s3PutObject: ReturnType<typeof vi.spyOn>;
  beforeAll(async () => {
    app = await buildTestApp();
    png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#2a9d8f" } }).png().toBuffer();
  });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await resetState(app);
    s3PutObject = vi.spyOn(app, "s3PutObject").mockResolvedValue(undefined);
  });

  async function upload(cookie: string | undefined, file: Buffer | null, folder?: string, contentType?: string) {
    const body = multipart(file, folder, contentType);
    return app.inject({ method: "POST", url: "/upload/image", payload: body.payload, headers: { ...body.headers, ...(cookie ? { cookie } : {}) } });
  }

  it("stores a resized WebP in the requested folder and returns its public URL", async () => {
    const user = await createUser(app);
    const cookie = await loginAsUser(app, user.email!);

    const res = await upload(cookie, png, "/cleanwalks/");

    expect(res.statusCode).toBe(200);
    const { filename, url } = res.json();
    expect(filename).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect(url).toBe(`${process.env.S3_PUBLIC_URL}/cleanwalks/${filename}`);

    const sent = s3PutObject.mock.calls[0][0] as { key: string; body: Buffer; contentType: string };
    expect(sent).toMatchObject({ key: `cleanwalks/${filename}`, contentType: "image/webp" });
    const stored = await sharp(sent.body).metadata();
    expect(stored).toMatchObject({ format: "webp", width: 1200, height: 800 });
  });

  it("works with the admin session too", async () => {
    const admin = await createUser(app, { role: "ADMIN" });
    const cookie = await loginAsAdmin(app, admin.email!);

    const res = await upload(cookie, png);

    expect(res.statusCode).toBe(200);
    expect((s3PutObject.mock.calls[0][0] as { key: string }).key).toBe(res.json().filename);
  });

  it("needs a session", async () => {
    const res = await upload(undefined, png);

    expect(res.statusCode).toBe(401);
    expect(s3PutObject).not.toHaveBeenCalled();
  });

  it("refuses a request without a file", async () => {
    const user = await createUser(app);
    const cookie = await loginAsUser(app, user.email!);

    const res = await upload(cookie, null, "cleanwalks");

    expect(res.statusCode).toBe(400);
  });

  it("returns 500 when the storage fails", async () => {
    const user = await createUser(app);
    const cookie = await loginAsUser(app, user.email!);
    s3PutObject.mockRejectedValueOnce(new Error("S3 down"));

    const res = await upload(cookie, png);

    expect(res.statusCode).toBe(500);
  });

  it("accepts a photo larger than 1 MB", async () => {
    const user = await createUser(app);
    const cookie = await loginAsUser(app, user.email!);
    // Random pixels do not compress: a PNG of several MB, like a phone photo.
    const raw = Buffer.from(Array.from({ length: 1500 * 1000 * 3 }, () => Math.floor(Math.random() * 256)));
    const big = await sharp(raw, { raw: { width: 1500, height: 1000, channels: 3 } }).png().toBuffer();
    expect(big.length).toBeGreaterThan(1024 * 1024);

    const res = await upload(cookie, big);

    expect(res.statusCode).toBe(200);
  });

  it("refuses a file over 10 MB", async () => {
    const user = await createUser(app);
    const cookie = await loginAsUser(app, user.email!);

    const res = await upload(cookie, Buffer.alloc(MAX_UPLOAD_BYTES + 1));

    expect(res.statusCode).toBe(413);
    expect(s3PutObject).not.toHaveBeenCalled();
  });

  it("refuses a file that is not an image", async () => {
    const user = await createUser(app);
    const cookie = await loginAsUser(app, user.email!);

    const wrongType = await upload(cookie, Buffer.from("%PDF-1.4"), undefined, "application/pdf");
    const unreadable = await upload(cookie, Buffer.from("not really a png"));

    expect([wrongType.statusCode, unreadable.statusCode]).toEqual([400, 400]);
    expect(s3PutObject).not.toHaveBeenCalled();
  });
});
