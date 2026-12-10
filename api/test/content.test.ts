import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, createUser, loginAsAdmin, loginAsUser, resetState, type App } from "./helpers.js";

describe("articles, cities and associations", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetState(app); });

  async function admin() {
    const user = await createUser(app, { role: "ADMIN", name: "Équipe Cleanwalk" });
    return { user, cookie: await loginAsAdmin(app, user.email!) };
  }

  describe("articles", () => {
    async function seedCategories() {
      await app.prisma.category.createMany({ data: [{ category: "Conseils" }, { category: "Événements" }] });
    }

    it("go through their whole life cycle with an admin", async () => {
      const { user, cookie } = await admin();
      await seedCategories();

      const created = await app.inject({
        method: "POST",
        url: "/articles",
        headers: { cookie },
        payload: { title: "Bien trier", description: "Les bases", content: "## Intro\n\n![Tri](https://cdn.test/articles/a.webp)", categoryIds: [1] },
      });
      const id = created.json().id;
      const updated = await app.inject({ method: "PUT", url: `/articles/${id}`, headers: { cookie }, payload: { title: "Bien trier ses déchets", categoryIds: [2] } });
      const one = await app.inject({ method: "GET", url: `/articles/${id}`, headers: { cookie } });
      const list = await app.inject({ method: "GET", url: "/articles", headers: { cookie } });
      const deleted = await app.inject({ method: "DELETE", url: `/articles/${id}`, headers: { cookie } });
      const gone = await app.inject({ method: "GET", url: `/articles/${id}`, headers: { cookie } });

      expect([created.statusCode, updated.statusCode, deleted.statusCode]).toEqual([201, 200, 200]);
      expect(one.json()).toMatchObject({
        title: "Bien trier ses déchets",
        content: "## Intro\n\n![Tri](https://cdn.test/articles/a.webp)",
        published: false,
        categoryIds: [2],
        author: { id: user.id, name: "Équipe Cleanwalk" },
      });
      expect(list.json()[0]).toMatchObject({ categories: ["Événements"], published: false });
      expect(gone.statusCode).toBe(404);
    });

    it("are signed by the admin who writes them, whatever authorId says", async () => {
      const { user, cookie } = await admin();
      const other = await createUser(app, { role: "ASSOCIATION" });

      const res = await app.inject({
        method: "POST",
        url: "/articles",
        headers: { cookie },
        payload: { title: "Signé", authorId: other.id, description: "", content: "Texte" },
      });

      expect(res.statusCode).toBe(201);
      expect(await app.prisma.article.findUnique({ where: { id: res.json().id } })).toMatchObject({ authorId: user.id });
    });

    it("hide drafts from everyone but admins", async () => {
      const { user, cookie } = await admin();
      const draft = await app.prisma.article.create({ data: { title: "Brouillon", authorId: user.id, description: "", content: "", published: false } });
      await app.prisma.article.create({ data: { title: "Publié", authorId: user.id, description: "", content: "", published: true } });

      const publicList = await app.inject({ method: "GET", url: "/articles" });
      const publicOne = await app.inject({ method: "GET", url: `/articles/${draft.id}` });
      const adminList = await app.inject({ method: "GET", url: "/articles", headers: { cookie } });
      const adminOne = await app.inject({ method: "GET", url: `/articles/${draft.id}`, headers: { cookie } });

      expect(publicList.json().map((a: { title: string }) => a.title)).toEqual(["Publié"]);
      expect(publicOne.statusCode).toBe(404);
      expect(adminList.json()).toHaveLength(2);
      expect(adminOne.json()).toMatchObject({ title: "Brouillon", published: false });
    });

    it("can remove their preview picture", async () => {
      const { user, cookie } = await admin();
      const article = await app.prisma.article.create({
        data: { title: "Avec image", authorId: user.id, description: "", content: "", published: true, previewPicture: "https://cdn.test/a.webp" },
      });

      const res = await app.inject({ method: "PUT", url: `/articles/${article.id}`, headers: { cookie }, payload: { previewPicture: null } });

      expect(res.statusCode).toBe(200);
      expect(await app.prisma.article.findUnique({ where: { id: article.id } })).toMatchObject({ previewPicture: null });
    });

    it("are listed newest first", async () => {
      const { user } = await admin();
      await app.prisma.article.create({ data: { title: "Old", authorId: user.id, description: "", content: {}, published: true, createdAt: new Date("2025-01-01") } });
      await app.prisma.article.create({ data: { title: "New", authorId: user.id, description: "", content: {}, published: true } });

      const res = await app.inject({ method: "GET", url: "/articles" });

      expect(res.json().map((a: { title: string }) => a.title)).toEqual(["New", "Old"]);
    });

    it("can only be written by an admin", async () => {
      const user = await createUser(app, { role: "ASSOCIATION" });
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({
        method: "POST",
        url: "/articles",
        headers: { cookie },
        payload: { title: "Pub", description: "", content: "Texte" },
      });

      expect(res.statusCode).toBe(401);
      expect(await app.prisma.article.count()).toBe(0);
    });

    it("return 404 when updating or deleting an unknown one", async () => {
      const { cookie } = await admin();

      const put = await app.inject({ method: "PUT", url: "/articles/999", headers: { cookie }, payload: { title: "?" } });
      const del = await app.inject({ method: "DELETE", url: "/articles/999", headers: { cookie } });

      expect([put.statusCode, del.statusCode]).toEqual([404, 404]);
    });
  });

  describe("cities", () => {
    it("are managed by an admin", async () => {
      const { cookie } = await admin();

      const created = await app.inject({ method: "POST", url: "/cities", headers: { cookie }, payload: { name: "Lyon" } });
      const id = created.json().city.id;
      const renamed = await app.inject({ method: "PUT", url: `/cities/${id}`, headers: { cookie }, payload: { name: "Lyon 7e" } });
      const one = await app.inject({ method: "GET", url: `/cities/${id}` });
      const deleted = await app.inject({ method: "DELETE", url: `/cities/${id}`, headers: { cookie } });

      expect([created.statusCode, renamed.statusCode, deleted.statusCode]).toEqual([201, 200, 200]);
      expect(one.json()).toEqual({ id, name: "Lyon 7e" });
      expect((await app.inject({ method: "GET", url: `/cities/${id}` })).statusCode).toBe(404);
    });

    it("are listed for everyone", async () => {
      await app.prisma.city.createMany({ data: [{ name: "Lyon" }, { name: "Grenoble" }] });

      const res = await app.inject({ method: "GET", url: "/cities" });

      expect(res.json().map((c: { name: string }) => c.name).sort()).toEqual(["Grenoble", "Lyon"]);
    });

    it("cannot be created by a user", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "POST", url: "/cities", headers: { cookie }, payload: { name: "Lyon" } });

      expect(res.statusCode).toBe(401);
    });

    it("return 404 when updating or deleting an unknown one", async () => {
      const { cookie } = await admin();

      const put = await app.inject({ method: "PUT", url: "/cities/999", headers: { cookie }, payload: { name: "?" } });
      const del = await app.inject({ method: "DELETE", url: "/cities/999", headers: { cookie } });

      expect([put.statusCode, del.statusCode]).toEqual([404, 404]);
    });
  });

  describe("associations", () => {
    it("are listed with their organization, without passwords", async () => {
      const association = await createUser(app, { role: "ASSOCIATION", name: "Rivages Propres" });
      await createUser(app, { role: "USER" });
      await app.prisma.organization.update({ where: { userId: association.id }, data: { description: "Nettoyage des berges" } });

      const list = await app.inject({ method: "GET", url: "/associations" });
      const one = await app.inject({ method: "GET", url: `/associations/${association.id}` });

      expect(list.json()).toEqual([expect.objectContaining({ name: "Rivages Propres", description: "Nettoyage des berges" })]);
      expect(one.json()).toMatchObject({ id: association.id, description: "Nettoyage des berges" });
      expect(one.json()).not.toHaveProperty("password");
    });

    it("return 404 for a user who is not an association", async () => {
      const user = await createUser(app);

      const res = await app.inject({ method: "GET", url: `/associations/${user.id}` });

      expect(res.statusCode).toBe(404);
    });

    it("can update their own page only", async () => {
      const association = await createUser(app, { role: "ASSOCIATION" });
      const other = await createUser(app, { role: "ASSOCIATION" });
      const cookie = await loginAsUser(app, association.email!);
      const payload = { description: "Nouvelle description", webSite: "https://rivages.example" };

      const own = await app.inject({ method: "PUT", url: `/associations/${association.id}`, headers: { cookie }, payload });
      const others = await app.inject({ method: "PUT", url: `/associations/${other.id}`, headers: { cookie }, payload });

      expect([own.statusCode, others.statusCode]).toEqual([200, 403]);
      expect(await app.prisma.organization.findUnique({ where: { userId: association.id } })).toMatchObject(payload);
      expect(await app.prisma.organization.findUnique({ where: { userId: other.id } })).toMatchObject({ description: null });
    });

    it("return 404 when an admin updates a user without an organization", async () => {
      const { cookie } = await admin();
      const user = await createUser(app);

      const res = await app.inject({ method: "PUT", url: `/associations/${user.id}`, headers: { cookie }, payload: { description: "?" } });

      expect(res.statusCode).toBe(404);
    });
  });
});
