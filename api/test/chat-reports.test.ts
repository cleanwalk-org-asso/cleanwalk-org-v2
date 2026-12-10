import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, createCleanwalk, createUser, loginAsAdmin, loginAsUser, resetState, type App } from "./helpers.js";

describe("chat message reports", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetState(app); });

  async function setup() {
    const host = await createUser(app, { role: "ASSOCIATION", name: "Asso" });
    const cleanwalk = await createCleanwalk(app, host.id, { name: "Berges du Rhône" });
    const author = await createUser(app, { name: "Auteur" });
    const message = await app.prisma.cleanwalkChatMessage.create({
      data: { cleanwalkId: cleanwalk.id, userId: author.id, user: author.name, text: "Message limite" },
    });
    const reporter = await createUser(app, { name: "Témoin" });
    const admin = await createUser(app, { role: "ADMIN" });
    return {
      cleanwalk,
      author,
      message,
      reporter,
      reporterCookie: await loginAsUser(app, reporter.email!),
      authorCookie: await loginAsUser(app, author.email!),
      adminCookie: await loginAsAdmin(app, admin.email!),
    };
  }

  const report = (messageId: number, cookie?: string, reason?: string) =>
    app.inject({
      method: "POST",
      url: `/cleanwalks/messages/${messageId}/report`,
      headers: cookie ? { cookie } : {},
      payload: reason === undefined ? {} : { reason },
    });

  describe("POST /cleanwalks/messages/:messageId/report", () => {
    it("records the report with its reason", async () => {
      const { message, reporter, reporterCookie } = await setup();

      const res = await report(message.id, reporterCookie, "  Insulte  ");

      expect(res.statusCode).toBe(201);
      expect(await app.prisma.chatMessageReport.findMany()).toEqual([
        expect.objectContaining({ messageId: message.id, reporterId: reporter.id, reason: "Insulte" }),
      ]);
    });

    it("counts a second report by the same person only once", async () => {
      const { message, reporterCookie } = await setup();

      await report(message.id, reporterCookie);
      const res = await report(message.id, reporterCookie);

      expect(res.statusCode).toBe(201);
      expect(await app.prisma.chatMessageReport.count()).toBe(1);
    });

    it("refuses a report of one's own message", async () => {
      const { message, authorCookie } = await setup();

      expect((await report(message.id, authorCookie)).statusCode).toBe(400);
    });

    it("requires a session", async () => {
      const { message } = await setup();

      expect((await report(message.id)).statusCode).toBe(401);
    });

    it("returns 404 for an unknown message", async () => {
      const { reporterCookie } = await setup();

      expect((await report(9999, reporterCookie)).statusCode).toBe(404);
    });
  });

  describe("admin", () => {
    it("lists reported messages with their original text and reports", async () => {
      const { message, cleanwalk, author, reporter, reporterCookie, adminCookie } = await setup();
      await report(message.id, reporterCookie, "Insulte");

      const res = await app.inject({ method: "GET", url: "/admin/chat-reports", headers: { cookie: adminCookie } });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([
        expect.objectContaining({
          messageId: message.id,
          text: "Message limite",
          author: { id: author.id, name: "Auteur" },
          cleanwalk: { id: cleanwalk.id, name: "Berges du Rhône" },
          reports: [expect.objectContaining({ reason: "Insulte", reporter: { id: reporter.id, name: "Témoin" } })],
        }),
      ]);
    });

    it("is reserved to admins", async () => {
      const { reporterCookie } = await setup();

      const res = await app.inject({ method: "GET", url: "/admin/chat-reports", headers: { cookie: reporterCookie } });

      expect(res.statusCode).toBe(401);
    });

    it("dismisses the reports and keeps the message", async () => {
      const { message, reporterCookie, adminCookie } = await setup();
      await report(message.id, reporterCookie);

      const res = await app.inject({
        method: "POST",
        url: `/admin/chat-reports/${message.id}/dismiss`,
        headers: { cookie: adminCookie },
      });

      expect(res.statusCode).toBe(200);
      expect(await app.prisma.chatMessageReport.count()).toBe(0);
      expect(await app.prisma.cleanwalkChatMessage.count()).toBe(1);
    });

    it("deletes the message along with its reports", async () => {
      const { message, reporterCookie, adminCookie } = await setup();
      await report(message.id, reporterCookie);

      const res = await app.inject({
        method: "DELETE",
        url: `/admin/chat-messages/${message.id}`,
        headers: { cookie: adminCookie },
      });

      expect(res.statusCode).toBe(200);
      expect(await app.prisma.cleanwalkChatMessage.count()).toBe(0);
      expect(await app.prisma.chatMessageReport.count()).toBe(0);
    });
  });
});
