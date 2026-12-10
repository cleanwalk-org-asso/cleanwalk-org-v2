import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, createUser, loginAsAdmin, loginAsUser, resetState, type App } from "./helpers.js";

const SLUGS = ["conditions-generales-utilisation", "mentions-legales", "politique-de-confidentialite"];

describe("legal pages", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await resetState(app);
    // resetState empties every table: put back the pages the migration creates.
    await app.prisma.legalPage.createMany({
      data: SLUGS.map((slug) => ({ slug, title: slug, content: `## ${slug}` })),
    });
  });

  async function adminCookie() {
    const admin = await createUser(app, { role: "ADMIN" });
    return { admin, cookie: await loginAsAdmin(app, admin.email!) };
  }

  const update = (slug: string, payload: object, cookie?: string) =>
    app.inject({ method: "PUT", url: `/legal-pages/${slug}`, payload, headers: cookie ? { cookie } : {} });

  it("lists the pages without their content", async () => {
    const res = await app.inject({ method: "GET", url: "/legal-pages" });

    expect(res.statusCode).toBe(200);
    expect(res.json().map((p: { slug: string }) => p.slug).sort()).toEqual(SLUGS);
    expect(res.json()[0]).not.toHaveProperty("content");
  });

  it("returns a page to anyone", async () => {
    const res = await app.inject({ method: "GET", url: "/legal-pages/mentions-legales" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ slug: "mentions-legales", content: "## mentions-legales" });
  });

  it("returns 404 for an unknown page", async () => {
    const res = await app.inject({ method: "GET", url: "/legal-pages/inconnue" });

    expect(res.statusCode).toBe(404);
  });

  it("lets an admin update a page and records who did it", async () => {
    const { admin, cookie } = await adminCookie();
    const before = await app.prisma.legalPage.findUniqueOrThrow({ where: { slug: "mentions-legales" } });

    const res = await update("mentions-legales", { title: "  Mentions légales ", content: "## Éditeur\n\nCleanwalk.org" }, cookie);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ title: "Mentions légales", content: "## Éditeur\n\nCleanwalk.org" });
    const stored = await app.prisma.legalPage.findUniqueOrThrow({ where: { slug: "mentions-legales" } });
    expect(stored.updatedById).toBe(admin.id);
    expect(stored.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("ignores an extra field such as the slug", async () => {
    const { cookie } = await adminCookie();

    const res = await update("mentions-legales", { title: "Titre", content: "Texte", slug: "autre" }, cookie);

    expect(res.json().slug).toBe("mentions-legales");
    expect(await app.prisma.legalPage.findUnique({ where: { slug: "autre" } })).toBeNull();
  });

  it("does not create a page that does not exist", async () => {
    const { cookie } = await adminCookie();

    const res = await update("nouvelle-page", { title: "Nouvelle", content: "Texte" }, cookie);

    expect(res.statusCode).toBe(404);
    expect(await app.prisma.legalPage.count()).toBe(SLUGS.length);
  });

  it("refuses visitors and users who are not admins", async () => {
    const user = await createUser(app, { role: "ASSOCIATION" });
    const cookie = await loginAsUser(app, user.email!);

    const anonymous = await update("mentions-legales", { title: "Piraté", content: "Piraté" });
    const notAdmin = await update("mentions-legales", { title: "Piraté", content: "Piraté" }, cookie);

    expect([anonymous.statusCode, notAdmin.statusCode]).toEqual([401, 401]);
    expect((await app.prisma.legalPage.findUniqueOrThrow({ where: { slug: "mentions-legales" } })).title).toBe("mentions-legales");
  });

  it.each([
    ["an empty content", { title: "Titre", content: "" }],
    ["an empty title", { title: "", content: "Texte" }],
  ])("refuses %s", async (_, payload) => {
    const { cookie } = await adminCookie();

    const res = await update("mentions-legales", payload, cookie);

    expect(res.statusCode).toBe(400);
  });
});

describe("legal pages migration", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });

  // resetState empties the table, so replay the INSERT of the migration to check its content.
  it("creates the three pages with their starting content", async () => {
    await resetState(app);
    const { readFile } = await import("node:fs/promises");
    const sql = await readFile(new URL("../prisma/migrations/20261210120000_add_legal_pages/migration.sql", import.meta.url), "utf8");
    await app.prisma.$executeRawUnsafe(sql.slice(sql.indexOf("INSERT INTO")));

    const pages = await app.prisma.legalPage.findMany({ orderBy: { slug: "asc" } });

    expect(pages.map((p) => p.slug)).toEqual(SLUGS);
    expect(pages.find((p) => p.slug === "conditions-generales-utilisation")!.title).toBe("Conditions générales d'utilisation");
    for (const page of pages) expect(page.content).toMatch(/^## /);
  });
});
