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

  describe("articles written by users", () => {
    const draft = { title: "Ma première cleanwalk", description: "Retour d'expérience", content: "## Le jour J\n\nOn a ramassé 20 kg." };

    async function author() {
      const user = await createUser(app, { role: "USER", name: "Camille" });
      return { user, cookie: await loginAsUser(app, user.email!) };
    }

    async function write(cookie: string, payload = draft) {
      const res = await app.inject({ method: "POST", url: "/articles/mine", headers: { cookie }, payload });
      expect(res.statusCode).toBe(201);
      return res.json().id as number;
    }

    const titles = async () => (await app.inject({ method: "GET", url: "/articles" })).json().map((a: { title: string }) => a.title);

    it("are saved as drafts, sent for review, then published once an admin approves them", async () => {
      const { cookie } = await author();
      const { cookie: adminCookie } = await admin();
      const id = await write(cookie);

      const saved = await app.inject({ method: "PUT", url: `/articles/mine/${id}`, headers: { cookie }, payload: { ...draft, title: "Notre première cleanwalk" } });
      expect(saved.json()).toMatchObject({ title: "Notre première cleanwalk", published: false, revision: { status: "DRAFT" } });
      expect(await titles()).toEqual([]);

      const submitted = await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });
      expect(submitted.json().revision).toMatchObject({ status: "PENDING" });

      const reviews = await app.inject({ method: "GET", url: "/admin/article-reviews", headers: { cookie: adminCookie } });
      expect(reviews.json()).toEqual([
        expect.objectContaining({ articleId: id, author: { id: expect.any(Number), name: "Camille" }, online: null, proposed: expect.objectContaining({ title: "Notre première cleanwalk", content: draft.content }) }),
      ]);

      const approved = await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/approve`, headers: { cookie: adminCookie } });
      expect(approved.statusCode).toBe(200);
      expect(await titles()).toEqual(["Notre première cleanwalk"]);
      const mine = (await app.inject({ method: "GET", url: "/articles/mine", headers: { cookie } })).json();
      expect(mine).toEqual([expect.objectContaining({ id, published: true, publishedAt: expect.any(String), revision: null })]);
    });

    it("show the rejection reason to their author, who can fix and send them again", async () => {
      const { cookie } = await author();
      const { cookie: adminCookie } = await admin();
      const id = await write(cookie);
      await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });

      const empty = await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/reject`, headers: { cookie: adminCookie }, payload: { reason: "   " } });
      const rejected = await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/reject`, headers: { cookie: adminCookie }, payload: { reason: "Ajoute une photo du ramassage" } });
      expect(empty.statusCode).toBe(400);
      expect(rejected.statusCode).toBe(200);

      const [mine] = (await app.inject({ method: "GET", url: "/articles/mine", headers: { cookie } })).json();
      expect(mine.revision).toMatchObject({ status: "REJECTED", rejectionReason: "Ajoute une photo du ramassage", reviewedAt: expect.any(String) });
      expect((await app.inject({ method: "GET", url: "/admin/article-reviews", headers: { cookie: adminCookie } })).json()).toEqual([]);

      // Modifié puis renvoyé : le motif disparaît.
      await app.inject({ method: "PUT", url: `/articles/mine/${id}`, headers: { cookie }, payload: { ...draft, content: draft.content + "\n\n![Sacs](https://cdn.test/articles/sacs.webp)" } });
      const again = await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });
      expect(again.json().revision).toMatchObject({ status: "PENDING", rejectionReason: null });
    });

    it("keep the online version visible while changes wait for review", async () => {
      const { cookie } = await author();
      const { cookie: adminCookie } = await admin();
      const id = await write(cookie);
      await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });
      await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/approve`, headers: { cookie: adminCookie } });

      await app.inject({ method: "PUT", url: `/articles/mine/${id}`, headers: { cookie }, payload: { ...draft, title: "Titre corrigé" } });
      await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });

      expect(await titles()).toEqual([draft.title]);
      const editable = (await app.inject({ method: "GET", url: `/articles/mine/${id}`, headers: { cookie } })).json();
      expect(editable).toMatchObject({ title: "Titre corrigé", published: true, revision: { status: "PENDING" } });
      const [review] = (await app.inject({ method: "GET", url: "/admin/article-reviews", headers: { cookie: adminCookie } })).json();
      expect(review).toMatchObject({ online: { title: draft.title }, proposed: { title: "Titre corrigé" } });
      const adminList = (await app.inject({ method: "GET", url: "/articles", headers: { cookie: adminCookie } })).json();
      expect(adminList[0]).toMatchObject({ title: draft.title, revisionStatus: "PENDING" });

      await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/approve`, headers: { cookie: adminCookie } });
      expect(await titles()).toEqual(["Titre corrigé"]);
    });

    it("can be withdrawn from review, and their changes discarded", async () => {
      const { cookie } = await author();
      const { cookie: adminCookie } = await admin();
      const id = await write(cookie);
      await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });

      const withdrawn = await app.inject({ method: "POST", url: `/articles/mine/${id}/withdraw`, headers: { cookie } });
      expect(withdrawn.json().revision).toMatchObject({ status: "DRAFT", submittedAt: null });
      expect((await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/approve`, headers: { cookie: adminCookie } })).statusCode).toBe(404);

      await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });
      await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/approve`, headers: { cookie: adminCookie } });
      await app.inject({ method: "PUT", url: `/articles/mine/${id}`, headers: { cookie }, payload: { ...draft, title: "Abandonné" } });
      const discarded = await app.inject({ method: "DELETE", url: `/articles/mine/${id}/revision`, headers: { cookie } });
      expect(discarded.json()).toMatchObject({ title: draft.title, revision: null });
    });

    it("cannot be sent without a title and a content", async () => {
      const { cookie } = await author();
      const id = await write(cookie, { ...draft, content: "  " });
      const res = await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });
      expect(res.statusCode).toBe(400);
    });

    it("are private to their author", async () => {
      const { cookie } = await author();
      const intruder = await createUser(app, { role: "USER" });
      const intruderCookie = await loginAsUser(app, intruder.email!);
      const id = await write(cookie);

      const read = await app.inject({ method: "GET", url: `/articles/mine/${id}`, headers: { cookie: intruderCookie } });
      const edit = await app.inject({ method: "PUT", url: `/articles/mine/${id}`, headers: { cookie: intruderCookie }, payload: draft });
      const remove = await app.inject({ method: "DELETE", url: `/articles/mine/${id}`, headers: { cookie: intruderCookie } });
      const list = await app.inject({ method: "GET", url: "/articles/mine", headers: { cookie: intruderCookie } });
      const anonymous = await app.inject({ method: "GET", url: "/articles/mine" });

      expect([read.statusCode, edit.statusCode, remove.statusCode]).toEqual([404, 404, 404]);
      expect(list.json()).toEqual([]);
      expect(anonymous.statusCode).toBe(401);
    });

    it("can only be approved or rejected by an admin", async () => {
      const { cookie } = await author();
      const id = await write(cookie);
      await app.inject({ method: "POST", url: `/articles/mine/${id}/submit`, headers: { cookie } });

      const list = await app.inject({ method: "GET", url: "/admin/article-reviews", headers: { cookie } });
      const approve = await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/approve`, headers: { cookie } });
      const reject = await app.inject({ method: "POST", url: `/admin/article-reviews/${id}/reject`, headers: { cookie }, payload: { reason: "Non" } });

      expect([list.statusCode, approve.statusCode, reject.statusCode]).toEqual([401, 401, 401]);
      expect(await titles()).toEqual([]);
    });

    it("are deleted with their revision", async () => {
      const { cookie } = await author();
      const id = await write(cookie);
      const res = await app.inject({ method: "DELETE", url: `/articles/mine/${id}`, headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(await app.prisma.articleRevision.count()).toBe(0);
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
      // Anyone can read these routes.
      expect(one.json()).not.toHaveProperty("email");
      expect(list.json()[0]).not.toHaveProperty("email");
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
