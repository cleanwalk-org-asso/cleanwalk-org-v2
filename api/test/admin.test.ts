import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PASSWORD, buildTestApp, cookieValue, createUser, loginAsAdmin, resetState, type App } from "./helpers.js";

describe("admin", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetState(app); });

  describe("POST /admin/login", () => {
    it("sets the admin cookie for an admin", async () => {
      const admin = await createUser(app, { role: "ADMIN" });

      const res = await app.inject({ method: "POST", url: "/admin/login", payload: { email: admin.email, password: PASSWORD } });

      expect(res.statusCode).toBe(200);
      expect(res.cookies.find((c) => c.name === "admin_token")).toMatchObject({ httpOnly: true, sameSite: "Strict" });
    });

    it("refuses a user who is not an admin, even with the right password", async () => {
      const user = await createUser(app, { role: "ASSOCIATION" });

      const res = await app.inject({ method: "POST", url: "/admin/login", payload: { email: user.email, password: PASSWORD } });

      expect(res.statusCode).toBe(401);
      expect(cookieValue(res, "admin_token")).toBeUndefined();
    });

    it("refuses a wrong password", async () => {
      const admin = await createUser(app, { role: "ADMIN" });

      const res = await app.inject({ method: "POST", url: "/admin/login", payload: { email: admin.email, password: "wrong-password" } });

      expect(res.statusCode).toBe(401);
    });

    it("is rate limited to 5 attempts a minute", async () => {
      const payload = { email: "nobody@example.test", password: PASSWORD };
      for (let i = 0; i < 5; i++) {
        await app.inject({ method: "POST", url: "/admin/login", payload });
      }

      const res = await app.inject({ method: "POST", url: "/admin/login", payload });

      expect(res.statusCode).toBe(429);
    });
  });

  describe("GET /admin/me", () => {
    it("returns the admin", async () => {
      const admin = await createUser(app, { role: "ADMIN" });
      const cookie = await loginAsAdmin(app, admin.email!);

      const res = await app.inject({ method: "GET", url: "/admin/me", headers: { cookie } });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ id: admin.id, role: "ADMIN" });
    });

    // The role in the database wins over the one in the token.
    it("refuses an admin demoted since login", async () => {
      const admin = await createUser(app, { role: "ADMIN" });
      const cookie = await loginAsAdmin(app, admin.email!);
      await app.prisma.user.update({ where: { id: admin.id }, data: { role: "USER" } });

      const res = await app.inject({ method: "GET", url: "/admin/me", headers: { cookie } });

      expect(res.statusCode).toBe(401);
    });
  });

  describe("profanity words", () => {
    it("are reserved to admins", async () => {
      const res = await app.inject({ method: "GET", url: "/admin/profanity-words" });

      expect(res.statusCode).toBe(401);
    });

    it("censor a new word right after it is added", async () => {
      const admin = await createUser(app, { role: "ADMIN" });
      const cookie = await loginAsAdmin(app, admin.email!);

      const add = await app.inject({
        method: "POST",
        url: "/admin/profanity-words",
        headers: { cookie },
        payload: { value: "Saperlipopette", kind: "BLOCK" },
      });
      const test = await app.inject({
        method: "POST",
        url: "/admin/profanity-words/test",
        headers: { cookie },
        payload: { text: "Oh saperlipopette !" },
      });

      expect(add.statusCode).toBe(201);
      expect(test.json().censored).toBe("Oh ************** !");
    });

    it("refuse a duplicate", async () => {
      const admin = await createUser(app, { role: "ADMIN" });
      const cookie = await loginAsAdmin(app, admin.email!);
      const payload = { value: "saperlipopette", kind: "BLOCK" };
      await app.inject({ method: "POST", url: "/admin/profanity-words", headers: { cookie }, payload });

      const res = await app.inject({ method: "POST", url: "/admin/profanity-words", headers: { cookie }, payload: { ...payload, value: "  SAPERLIPOPETTE " } });

      expect(res.statusCode).toBe(409);
    });
  });
});
