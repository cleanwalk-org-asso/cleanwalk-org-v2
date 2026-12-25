import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sendMail } from "../src/utils/mailer.js";
import {
  PASSWORD,
  buildTestApp,
  createUser,
  loginAsAdmin,
  loginAsUser,
  resetState,
  type App,
} from "./helpers.js";

describe("users", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await resetState(app);
    vi.mocked(sendMail).mockClear();
  });

  async function adminCookie() {
    const admin = await createUser(app, { role: "ADMIN", name: "Admin" });
    return { admin, cookie: await loginAsAdmin(app, admin.email!) };
  }

  describe("GET /users (admin)", () => {
    it("refuses a request without the admin cookie", async () => {
      const res = await app.inject({ method: "GET", url: "/users" });

      expect(res.statusCode).toBe(401);
    });

    // Both JWT namespaces share JWT_SECRET: a user token must not pass as an admin one.
    it("refuses a user token put in the admin_token cookie", async () => {
      const user = await createUser(app);
      const userCookie = await loginAsUser(app, user.email!);
      const accessToken = userCookie.match(/access_token=([^;]+)/)![1];

      const res = await app.inject({ method: "GET", url: "/users", headers: { cookie: `admin_token=${accessToken}` } });

      expect(res.statusCode).toBe(401);
    });

    it("returns one page and the total", async () => {
      const { cookie } = await adminCookie();
      for (let i = 0; i < 4; i++) await createUser(app);

      const res = await app.inject({ method: "GET", url: "/users?page=2&pageSize=2", headers: { cookie } });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body).toMatchObject({ total: 5, page: 2, pageSize: 2 });
      expect(body.items.map((u: { id: number }) => u.id)).toEqual([3, 4]);
      expect(body.items[0]).not.toHaveProperty("password");
    });

    it("leaves out deleted users and users without an email", async () => {
      const { cookie } = await adminCookie();
      await createUser(app, { email: null });
      const deleted = await createUser(app);
      await app.prisma.user.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });

      const res = await app.inject({ method: "GET", url: "/users", headers: { cookie } });

      expect(res.json().total).toBe(1);
    });

    it("searches the name and the email, ignoring case", async () => {
      const { cookie } = await adminCookie();
      await createUser(app, { name: "Camille Martin" });
      await createUser(app, { email: "contact@rivages.example" });
      await createUser(app, { name: "Sacha" });

      const byName = await app.inject({ method: "GET", url: "/users?search=MARTIN", headers: { cookie } });
      const byEmail = await app.inject({ method: "GET", url: "/users?search=rivages", headers: { cookie } });

      expect(byName.json().items.map((u: { name: string }) => u.name)).toEqual(["Camille Martin"]);
      expect(byEmail.json().items.map((u: { email: string }) => u.email)).toEqual(["contact@rivages.example"]);
    });

    it("finds a user by id", async () => {
      const { cookie } = await adminCookie();
      const user = await createUser(app);

      const res = await app.inject({ method: "GET", url: `/users?search=${user.id}`, headers: { cookie } });

      expect(res.json().items.map((u: { id: number }) => u.id)).toContain(user.id);
    });

    it("filters on several roles", async () => {
      const { cookie } = await adminCookie();
      await createUser(app, { role: "USER" });
      await createUser(app, { role: "ASSOCIATION" });

      const res = await app.inject({ method: "GET", url: "/users?roles=ADMIN&roles=ASSOCIATION", headers: { cookie } });

      expect(res.json().items.map((u: { role: string }) => u.role).sort()).toEqual(["ADMIN", "ASSOCIATION"]);
    });

    it("sorts on the requested column", async () => {
      const { cookie } = await adminCookie();
      await createUser(app, { name: "Zoé" });
      await createUser(app, { name: "Bastien" });

      const res = await app.inject({ method: "GET", url: "/users?sortBy=name&sortDir=desc", headers: { cookie } });

      expect(res.json().items.map((u: { name: string }) => u.name)).toEqual(["Zoé", "Bastien", "Admin"]);
    });

    it.each([
      ["a page size over 100", "pageSize=101"],
      ["page 0", "page=0"],
      ["an unknown sort column", "sortBy=password"],
      ["an unknown role", "roles=SUPERADMIN"],
    ])("refuses %s", async (_, query) => {
      const { cookie } = await adminCookie();

      const res = await app.inject({ method: "GET", url: `/users?${query}`, headers: { cookie } });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("PUT /users/:id", () => {
    it("lets users update their own profile", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "PUT", url: `/users/${user.id}`, headers: { cookie }, payload: { name: "New name" } });

      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe("New name");
    });

    it("refuses to update someone else", async () => {
      const user = await createUser(app);
      const other = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "PUT", url: `/users/${other.id}`, headers: { cookie }, payload: { name: "Hacked" } });

      expect(res.statusCode).toBe(403);
      expect((await app.prisma.user.findUniqueOrThrow({ where: { id: other.id } })).name).not.toBe("Hacked");
    });

    it("lets an admin update anyone", async () => {
      const { cookie } = await adminCookie();
      const user = await createUser(app);

      const res = await app.inject({ method: "PUT", url: `/users/${user.id}`, headers: { cookie }, payload: { name: "Renamed" } });

      expect(res.statusCode).toBe(200);
    });

    it("ignores a role or password sent in the body", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({
        method: "PUT",
        url: `/users/${user.id}`,
        headers: { cookie },
        payload: { name: "Still user", role: "ADMIN", password: "new-password" },
      });

      expect(res.statusCode).toBe(200);
      const stored = await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored.role).toBe("USER");
      expect(stored.password).toBe(user.password);
    });

    it("refuses a request without a session", async () => {
      const user = await createUser(app);

      const res = await app.inject({ method: "PUT", url: `/users/${user.id}`, payload: { name: "Anon" } });

      expect(res.statusCode).toBe(401);
    });
  });

  describe("PUT /users/:id/role", () => {
    const switchRole = (id: number, cookie: string | undefined, payload: object) =>
      app.inject({ method: "PUT", url: `/users/${id}/role`, headers: cookie ? { cookie } : {}, payload });

    it("turns a personal account into a public association", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await switchRole(user.id, cookie, { role: "ASSOCIATION", name: "Rivages Propres" });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ id: user.id, email: user.email, role: "ASSOCIATION", name: "Rivages Propres" });
      const list = await app.inject({ method: "GET", url: "/associations" });
      expect(list.json()).toEqual([expect.objectContaining({ id: user.id, name: "Rivages Propres" })]);
      const update = await app.inject({ method: "PUT", url: `/associations/${user.id}`, headers: { cookie }, payload: { description: "Berges" } });
      expect(update.statusCode).toBe(200);
    });

    it("hides an association turned into a personal account, and restores its page on the way back", async () => {
      const association = await createUser(app, { role: "ASSOCIATION" });
      await app.prisma.organization.update({ where: { userId: association.id }, data: { description: "Berges" } });
      const cookie = await loginAsUser(app, association.email!);
      const url = `/associations/${association.id}`;

      const res = await switchRole(association.id, cookie, { role: "USER" });

      expect(res.json()).toMatchObject({ role: "USER", name: association.name });
      expect((await app.inject({ method: "GET", url: "/associations" })).json()).toEqual([]);
      expect((await app.inject({ method: "GET", url })).statusCode).toBe(404);
      const update = await app.inject({ method: "PUT", url, headers: { cookie }, payload: { description: "Hidden" } });
      expect(update.statusCode).toBe(404);

      await switchRole(association.id, cookie, { role: "ASSOCIATION" });

      expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ description: "Berges" });
    });

    it("refuses to make someone an admin", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await switchRole(user.id, cookie, { role: "ADMIN" });

      expect(res.statusCode).toBe(400);
      expect((await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role).toBe("USER");
    });

    it("refuses to change an admin account", async () => {
      const { admin, cookie } = await adminCookie();

      const res = await switchRole(admin.id, cookie, { role: "USER" });

      expect(res.statusCode).toBe(403);
      expect((await app.prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).role).toBe("ADMIN");
    });

    it("is limited to the account's owner and admins", async () => {
      const user = await createUser(app);
      const other = await createUser(app);
      const cookie = await loginAsUser(app, other.email!);
      const { cookie: admin } = await adminCookie();

      const anonymous = await switchRole(user.id, undefined, { role: "ASSOCIATION" });
      const someoneElse = await switchRole(user.id, cookie, { role: "ASSOCIATION" });
      const byAdmin = await switchRole(user.id, admin, { role: "ASSOCIATION" });

      expect([anonymous.statusCode, someoneElse.statusCode, byAdmin.statusCode]).toEqual([401, 403, 200]);
    });

    it("never brings back an account deleted at the same time", async () => {
      for (let i = 0; i < 5; i++) {
        const user = await createUser(app);
        const cookie = await loginAsUser(app, user.email!);

        await Promise.all([
          switchRole(user.id, cookie, { role: "ASSOCIATION", name: "Back again" }),
          app.inject({ method: "DELETE", url: `/users/${user.id}`, headers: { cookie }, payload: { password: PASSWORD } }),
        ]);

        const stored = await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        expect(stored).toMatchObject({ name: "deleted_user", role: "USER" });
        expect(await app.prisma.organization.findUnique({ where: { userId: user.id } })).toBeNull();
      }
    });

    it("returns 404 for a deleted account", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);
      await app.prisma.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });

      const res = await switchRole(user.id, cookie, { role: "ASSOCIATION" });

      expect(res.statusCode).toBe(404);
    });
  });

  describe("DELETE /users/:id", () => {
    it("anonymises the account, ends its sessions' data and sends an email", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "DELETE", url: `/users/${user.id}`, headers: { cookie }, payload: { password: PASSWORD } });

      expect(res.statusCode).toBe(204);
      const stored = await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored).toMatchObject({ name: "deleted_user", email: null, password: null, profilePicture: null });
      expect(stored.deletedAt).not.toBeNull();
      expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: user.email }));
    });

    it("deletes the organization of an association", async () => {
      const association = await createUser(app, { role: "ASSOCIATION" });
      const cookie = await loginAsUser(app, association.email!);

      const res = await app.inject({ method: "DELETE", url: `/users/${association.id}`, headers: { cookie }, payload: { password: PASSWORD } });

      expect(res.statusCode).toBe(204);
      expect(await app.prisma.organization.findUnique({ where: { userId: association.id } })).toBeNull();
    });

    it("deletes the organization kept by a former association", async () => {
      const association = await createUser(app, { role: "ASSOCIATION" });
      const cookie = await loginAsUser(app, association.email!);
      await app.inject({ method: "PUT", url: `/users/${association.id}/role`, headers: { cookie }, payload: { role: "USER" } });

      const res = await app.inject({ method: "DELETE", url: `/users/${association.id}`, headers: { cookie }, payload: { password: PASSWORD } });

      expect(res.statusCode).toBe(204);
      expect(await app.prisma.organization.findUnique({ where: { userId: association.id } })).toBeNull();
    });

    it("refuses a wrong password", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "DELETE", url: `/users/${user.id}`, headers: { cookie }, payload: { password: "wrong-password" } });

      expect(res.statusCode).toBe(400);
      expect((await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).deletedAt).toBeNull();
    });

    it("refuses to delete someone else", async () => {
      const user = await createUser(app);
      const other = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "DELETE", url: `/users/${other.id}`, headers: { cookie }, payload: { password: PASSWORD } });

      expect(res.statusCode).toBe(403);
    });

    it("refuses to delete an admin account", async () => {
      const admin = await createUser(app, { role: "ADMIN" });
      const cookie = await loginAsUser(app, admin.email!);

      const res = await app.inject({ method: "DELETE", url: `/users/${admin.id}`, headers: { cookie }, payload: { password: PASSWORD } });

      expect(res.statusCode).toBe(403);
    });
  });
});
