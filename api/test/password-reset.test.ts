import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TOKEN_TTL_SEC, userKey } from "../src/utils/crypro.js";
import { sendMail } from "../src/utils/mailer.js";
import { buildTestApp, createUser, loginAsUser, resetState, type App } from "./helpers.js";

describe("password reset", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await resetState(app);
    vi.mocked(sendMail).mockReset().mockResolvedValue(undefined as never);
  });

  const forgot = (email: string) => app.inject({ method: "POST", url: "/auth/forgot-password", payload: { email } });
  const reset = (token: string, password: string) =>
    app.inject({ method: "POST", url: "/auth/reset-password", payload: { token, password } });

  /** Makes the last link look more than a minute old. */
  async function skipCooldown(userId: number) {
    await app.redis.expire(userKey(userId), TOKEN_TTL_SEC - 61);
  }

  /** The token from the link of the last email sent. */
  function tokenFromLastEmail() {
    const { html } = vi.mocked(sendMail).mock.lastCall![0] as { html: string };
    return html.match(/\/reset-password\/([\w-]+)/)![1];
  }

  it("emails a link whose token sets a new password once", async () => {
    const user = await createUser(app);

    const res = await forgot(user.email!);
    const token = tokenFromLastEmail();
    const first = await reset(token, "new-password-1");
    const replay = await reset(token, "new-password-2");

    expect(res.statusCode).toBe(200);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: user.email }));
    expect(first.statusCode).toBe(200);
    expect(replay.statusCode).toBe(400);
    await expect(loginAsUser(app, user.email!, "new-password-1")).resolves.toContain("access_token=");
  });

  // Same answer either way, so the endpoint does not reveal who has an account.
  it("answers the same for an unknown email, without sending anything", async () => {
    const user = await createUser(app);

    const known = await forgot(user.email!);
    const unknown = await forgot("nobody@example.test");

    expect(unknown.statusCode).toBe(200);
    expect(unknown.json()).toEqual(known.json());
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("only stores a hash of the token, with an expiry", async () => {
    const user = await createUser(app);

    await forgot(user.email!);
    const token = tokenFromLastEmail();

    const keys = await app.redis.keys("pwdreset:token:*");
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain(token);
    const ttl = await app.redis.ttl(keys[0]);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(30 * 60);
  });

  it("revokes the previous link when a new one is asked for", async () => {
    const user = await createUser(app);

    await forgot(user.email!);
    const oldToken = tokenFromLastEmail();
    await skipCooldown(user.id);
    await forgot(user.email!);
    const newToken = tokenFromLastEmail();

    expect((await reset(oldToken, "new-password")).statusCode).toBe(400);
    expect((await reset(newToken, "new-password")).statusCode).toBe(200);
  });

  it("tells how long the link is valid", async () => {
    const user = await createUser(app);

    await forgot(user.email!);

    const { html, text } = vi.mocked(sendMail).mock.lastCall![0] as { html: string; text: string };
    expect(html).toContain("expirera dans 30 minutes");
    expect(text).toContain("expirera dans 30 minutes");
  });

  it("sends at most one email a minute to the same account", async () => {
    const user = await createUser(app);

    await forgot(user.email!);
    const firstToken = tokenFromLastEmail();
    const again = await forgot(user.email!);

    expect(again.statusCode).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    // The first link still works.
    expect((await reset(firstToken, "new-password")).statusCode).toBe(200);
  });

  it("is rate limited to 5 requests per IP every 15 minutes", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await forgot(`nobody${i}@example.test`)).statusCode).toBe(200);
    }

    const res = await forgot("nobody@example.test");

    expect(res.statusCode).toBe(429);
  });

  it("refuses an invented token", async () => {
    const res = await reset("not-a-real-token", "new-password");

    expect(res.statusCode).toBe(400);
  });

  it("returns 500 when the email cannot be sent", async () => {
    const user = await createUser(app);
    vi.mocked(sendMail).mockRejectedValueOnce(new Error("SMTP down"));

    const res = await forgot(user.email!);

    expect(res.statusCode).toBe(500);
  });
});
