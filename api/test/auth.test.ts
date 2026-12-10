import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  PASSWORD,
  buildTestApp,
  cookieHeader,
  cookieValue,
  createUser,
  loginAsUser,
  resetState,
  type App,
} from "./helpers.js";

describe("auth", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetState(app); });

  describe("POST /auth/register", () => {
    const valid = { name: "Camille", email: "camille@example.test", password: "s3cret-pass", role: "USER" };

    it("creates the user with a hashed password", async () => {
      const res = await app.inject({ method: "POST", url: "/auth/register", payload: valid });

      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ email: valid.email, name: valid.name });
      const user = await app.prisma.user.findUniqueOrThrow({ where: { email: valid.email } });
      expect(user.role).toBe("USER");
      expect(user.password).not.toBe(valid.password);
      expect(user.password).toMatch(/^\$2[aby]\$/);
    });

    it("creates the organization of an association", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/auth/register",
        payload: { ...valid, role: "ASSOCIATION" },
      });

      expect(res.statusCode).toBe(201);
      const org = await app.prisma.organization.findUnique({ where: { userId: res.json().id } });
      expect(org).not.toBeNull();
    });

    it("refuses an email already registered", async () => {
      await createUser(app, { email: valid.email });

      const res = await app.inject({ method: "POST", url: "/auth/register", payload: valid });

      expect(res.statusCode).toBe(400);
      expect(await app.prisma.user.count()).toBe(1);
    });

    it("refuses to create an admin", async () => {
      const res = await app.inject({ method: "POST", url: "/auth/register", payload: { ...valid, role: "ADMIN" } });

      expect(res.statusCode).toBe(400);
      expect(await app.prisma.user.count()).toBe(0);
    });

    it.each([
      ["a short password", { password: "short" }],
      ["an invalid email", { email: "not-an-email" }],
      ["a one-letter name", { name: "A" }],
    ])("refuses %s", async (_, override) => {
      const res = await app.inject({ method: "POST", url: "/auth/register", payload: { ...valid, ...override } });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("POST /auth/login", () => {
    it("sets the access and refresh cookies and stores the refresh token", async () => {
      const user = await createUser(app);

      const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: user.email, password: PASSWORD } });

      expect(res.statusCode).toBe(200);
      expect(res.json().user).toMatchObject({ id: user.id, email: user.email, role: "USER" });
      expect(res.json().user).not.toHaveProperty("password");
      const access = res.cookies.find((c) => c.name === "access_token");
      expect(access).toMatchObject({ httpOnly: true, sameSite: "Strict" });
      const refresh = cookieValue(res, "refresh_token");
      expect(await app.prisma.refreshToken.findUnique({ where: { token: refresh } })).not.toBeNull();
    });

    it("refuses a wrong password", async () => {
      const user = await createUser(app);

      const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: user.email, password: "wrong-password" } });

      expect(res.statusCode).toBe(401);
      expect(cookieValue(res, "access_token")).toBeUndefined();
    });

    it("refuses an unknown email", async () => {
      const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "nobody@example.test", password: PASSWORD } });

      expect(res.statusCode).toBe(401);
    });

    it("refuses an account without a password (Google sign-in)", async () => {
      const user = await createUser(app, { password: null });

      const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: user.email, password: PASSWORD } });

      expect(res.statusCode).toBe(401);
    });

    it("is rate limited to 10 attempts a minute", async () => {
      const payload = { email: "nobody@example.test", password: PASSWORD };
      for (let i = 0; i < 10; i++) {
        const res = await app.inject({ method: "POST", url: "/auth/login", payload });
        expect(res.statusCode).toBe(401);
      }

      const res = await app.inject({ method: "POST", url: "/auth/login", payload });

      expect(res.statusCode).toBe(429);
    });
  });

  describe("GET /auth/me", () => {
    it("returns the logged-in user", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ id: user.id, email: user.email });
    });

    it("refuses a request without a session", async () => {
      const res = await app.inject({ method: "GET", url: "/auth/me" });

      expect(res.statusCode).toBe(401);
    });

    it("refuses a forged token", async () => {
      const res = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: "access_token=not.a.jwt" } });

      expect(res.statusCode).toBe(401);
    });
  });

  describe("POST /auth/refresh", () => {
    it("rotates the refresh token: the old one stops working", async () => {
      const user = await createUser(app);
      const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email: user.email, password: PASSWORD } });
      const oldRefresh = cookieValue(login, "refresh_token");

      const res = await app.inject({ method: "POST", url: "/auth/refresh", headers: { cookie: `refresh_token=${oldRefresh}` } });

      expect(res.statusCode).toBe(204);
      const newRefresh = cookieValue(res, "refresh_token");
      expect(newRefresh).toBeDefined();
      expect(newRefresh).not.toBe(oldRefresh);
      const me = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: cookieHeader(res) } });
      expect(me.statusCode).toBe(200);

      const replay = await app.inject({ method: "POST", url: "/auth/refresh", headers: { cookie: `refresh_token=${oldRefresh}` } });
      expect(replay.statusCode).toBe(401);
    });

    it("refuses an expired refresh token", async () => {
      const user = await createUser(app);
      await app.prisma.refreshToken.create({
        data: { token: "expired-token", userId: user.id, expiresAt: new Date(Date.now() - 1000) },
      });

      const res = await app.inject({ method: "POST", url: "/auth/refresh", headers: { cookie: "refresh_token=expired-token" } });

      expect(res.statusCode).toBe(401);
    });

    it("refuses a request without a refresh token", async () => {
      const res = await app.inject({ method: "POST", url: "/auth/refresh" });

      expect(res.statusCode).toBe(401);
    });
  });

  describe("POST /auth/logout", () => {
    it("deletes the refresh token and clears the cookies", async () => {
      const user = await createUser(app);
      const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email: user.email, password: PASSWORD } });
      const refresh = cookieValue(login, "refresh_token");

      const res = await app.inject({ method: "POST", url: "/auth/logout", headers: { cookie: cookieHeader(login) } });

      expect(res.statusCode).toBe(204);
      expect(await app.prisma.refreshToken.findUnique({ where: { token: refresh } })).toBeNull();
      expect(cookieValue(res, "access_token")).toBe("");
      expect(cookieValue(res, "refresh_token")).toBe("");
    });
  });
});
