import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTestApp, resetState, type App } from "./helpers.js";

describe("Google signup", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await resetState(app);
    const google = (app as unknown as { googleOAuth2: { getAccessTokenFromAuthorizationCodeFlow: unknown } }).googleOAuth2;
    google.getAccessTokenFromAuthorizationCodeFlow = (_req: unknown, done: (err: null, result: unknown) => void) =>
      done(null, { token: { access_token: "google-token" } });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ name: "Camille", email: "camille@example.test", picture: null })));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  async function signup(cookie?: string) {
    await app.inject({ method: "GET", url: "/auth/login/google/callback", headers: cookie ? { cookie } : {} });
    return app.prisma.user.findUniqueOrThrow({ where: { email: "camille@example.test" }, include: { organization: true } });
  }

  it("creates a personal account by default", async () => {
    expect(await signup()).toMatchObject({ role: "USER", organization: null });
  });

  it("creates an association when it was chosen", async () => {
    const user = await signup("desired_role=ASSOCIATION");

    expect(user.role).toBe("ASSOCIATION");
    expect(user.organization).not.toBeNull();
  });

  it("does not create an admin from a forged cookie", async () => {
    expect((await signup("desired_role=ADMIN")).role).toBe("USER");
  });
});
