import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { buildTestApp, createCleanwalk, createUser, loginAsAdmin, loginAsUser, resetState, type App } from "./helpers.js";

type Message = { id: number; authorId: number | null; user: string; text: string; avatar?: string; date: string; isOrganizer: boolean; isAdmin: boolean };

describe("cleanwalk chat (WebSocket)", () => {
  let app: App;
  const sockets: WebSocket[] = [];
  let baseUrl: string;
  // A real server and client: app.injectWS sends the protocol version as a number, which
  // ws 8.23 refuses.
  beforeAll(async () => {
    app = await buildTestApp();
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = address.replace(/^http/, "ws");
  });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    sockets.splice(0).forEach((ws) => ws.terminate());
    await resetState(app);
  });

  /**
   * Opens the chat of a cleanwalk and collects what the server sends. The first frame is
   * always the history, which also proves the session check has been started.
   */
  async function connect(cleanwalkId: number | string, cookie?: string) {
    const frames: unknown[] = [];
    const ws = new WebSocket(`${baseUrl}/ws/cleanwalk/${cleanwalkId}`, { headers: cookie ? { cookie } : {} });
    sockets.push(ws);
    ws.on("message", (data) => frames.push(JSON.parse(data.toString())));
    await new Promise((resolve, reject) => ws.once("open", resolve).once("error", reject));
    const next = async (count = frames.length + 1) => {
      await expect.poll(() => frames.length, { timeout: 3000 }).toBeGreaterThanOrEqual(count);
      return frames[count - 1];
    };
    const history = (await next()) as { type: string; messages: Message[] };
    return { ws, frames, next, history };
  }

  async function setup() {
    const host = await createUser(app, { role: "ASSOCIATION", name: "Asso du Rhône" });
    const cleanwalk = await createCleanwalk(app, host.id);
    return { host, cleanwalk, hostCookie: await loginAsUser(app, host.email!) };
  }

  it("sends a message to everyone in the room, signed with the sender's account", async () => {
    const { cleanwalk } = await setup();
    const user = await createUser(app, { name: "Camille" });
    const sender = await connect(cleanwalk.id, await loginAsUser(app, user.email!));
    const reader = await connect(cleanwalk.id);

    // The name sent by the client is ignored.
    sender.ws.send(JSON.stringify({ text: "  Salut !  ", user: "Admin" }));

    const received = (await reader.next(2)) as Message;
    expect(received).toMatchObject({ user: "Camille", text: "Salut !", isOrganizer: false, isAdmin: false, authorId: user.id });
    expect(received.id).toEqual(expect.any(Number));
    expect(await sender.next(2)).toEqual(received);
    expect(await app.prisma.cleanwalkChatMessage.findFirst()).toMatchObject({ userId: user.id, user: "Camille" });
  });

  it("flags the host's messages as the organizer's", async () => {
    const { cleanwalk, hostCookie } = await setup();
    const chat = await connect(cleanwalk.id, hostCookie);

    chat.ws.send(JSON.stringify({ text: "Rendez-vous à 10 h" }));

    expect(await chat.next(2)).toMatchObject({ user: "Asso du Rhône", isOrganizer: true });
  });

  it("flags an admin's messages", async () => {
    const { cleanwalk } = await setup();
    const admin = await createUser(app, { role: "ADMIN", name: "Modération" });
    const chat = await connect(cleanwalk.id, await loginAsUser(app, admin.email!));

    chat.ws.send(JSON.stringify({ text: "Restez courtois" }));

    expect(await chat.next(2)).toMatchObject({ user: "Modération", isAdmin: true, isOrganizer: false });
  });

  it("lets a visitor without a session read but not write", async () => {
    const { cleanwalk, hostCookie } = await setup();
    const visitor = await connect(cleanwalk.id);
    const host = await connect(cleanwalk.id, hostCookie);

    visitor.ws.send(JSON.stringify({ text: "Spam" }));
    host.ws.send(JSON.stringify({ text: "Bienvenue" }));

    expect(await visitor.next(2)).toMatchObject({ text: "Bienvenue" });
    expect(await app.prisma.cleanwalkChatMessage.count()).toBe(1);
  });

  it("ignores frames that are not a message", async () => {
    const { cleanwalk, hostCookie } = await setup();
    const chat = await connect(cleanwalk.id, hostCookie);

    chat.ws.send("not json");
    chat.ws.send(JSON.stringify({ text: "   " }));
    chat.ws.send(JSON.stringify({ text: 42 }));
    chat.ws.send(JSON.stringify({ text: "Le seul valide" }));

    expect(await chat.next(2)).toMatchObject({ text: "Le seul valide" });
    expect(await app.prisma.cleanwalkChatMessage.count()).toBe(1);
  });

  it("cuts messages at 1000 characters", async () => {
    const { cleanwalk, hostCookie } = await setup();
    const chat = await connect(cleanwalk.id, hostCookie);

    chat.ws.send(JSON.stringify({ text: "a".repeat(1500) }));

    expect(((await chat.next(2)) as Message).text).toHaveLength(1000);
  });

  it("sends the last messages on connection, censored and with the author's current name", async () => {
    const { host, cleanwalk } = await setup();
    await app.prisma.profanityWord.create({ data: { value: "zut", kind: "BLOCK" } });
    await app.profanity.reload();
    await app.prisma.cleanwalkChatMessage.create({ data: { cleanwalkId: cleanwalk.id, userId: host.id, user: "Old name", text: "Oh zut" } });
    await app.prisma.user.update({ where: { id: host.id }, data: { name: "New name" } });

    const { history } = await connect(cleanwalk.id);

    expect(history.type).toBe("history");
    expect(history.messages).toEqual([
      expect.objectContaining({ user: "New name", text: "Oh ***", isOrganizer: true }),
    ]);
  });

  it("keeps the name saved with the message once its author deleted their account", async () => {
    const { cleanwalk } = await setup();
    const user = await createUser(app, { name: "Léa" });
    await app.prisma.cleanwalkChatMessage.create({ data: { cleanwalkId: cleanwalk.id, userId: user.id, user: "Léa", text: "Merci !" } });
    await app.prisma.user.update({ where: { id: user.id }, data: { name: "deleted_user", deletedAt: new Date() } });

    const { history } = await connect(cleanwalk.id);

    expect(history.messages[0]).toMatchObject({ user: "Léa", text: "Merci !" });
  });

  it("keeps rooms apart", async () => {
    const { host, cleanwalk, hostCookie } = await setup();
    const other = await createCleanwalk(app, host.id);
    const here = await connect(cleanwalk.id, hostCookie);
    const elsewhere = await connect(other.id);

    here.ws.send(JSON.stringify({ text: "Seulement ici" }));
    await here.next(2);

    expect(elsewhere.frames).toHaveLength(1);
  });

  it("removes a message deleted by an admin from open chats", async () => {
    const { cleanwalk, hostCookie } = await setup();
    const admin = await createUser(app, { role: "ADMIN" });
    const chat = await connect(cleanwalk.id, hostCookie);
    chat.ws.send(JSON.stringify({ text: "À supprimer" }));
    const sent = (await chat.next(2)) as Message;

    const res = await app.inject({
      method: "DELETE",
      url: `/admin/chat-messages/${sent.id}`,
      headers: { cookie: await loginAsAdmin(app, admin.email!) },
    });

    expect(res.statusCode).toBe(200);
    expect(await chat.next(3)).toEqual({ type: "deleted", id: sent.id });
  });
});
