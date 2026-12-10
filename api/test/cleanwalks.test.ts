import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  buildTestApp,
  createCleanwalk,
  createUser,
  daysFromNow,
  loginAsAdmin,
  loginAsUser,
  resetState,
  type App,
} from "./helpers.js";

describe("cleanwalks", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetState(app); });

  /** A user, their session cookie, and a cleanwalk they host. */
  async function hostWithCleanwalk(data?: Parameters<typeof createCleanwalk>[2]) {
    const host = await createUser(app, { role: "ASSOCIATION" });
    const cookie = await loginAsUser(app, host.email!);
    const cleanwalk = await createCleanwalk(app, host.id, data);
    return { host, cookie, cleanwalk };
  }

  async function participant(cleanwalkId: number, nbPerson = 1) {
    const user = await createUser(app);
    await app.prisma.cleanwalkUser.create({ data: { userId: user.id, cleanwalkId, nbPerson, isHost: false } });
    return { user, cookie: await loginAsUser(app, user.email!) };
  }

  const names = (res: { json: () => { name: string }[] }) => res.json().map((c) => c.name);

  describe("POST /cleanwalks", () => {
    const body = {
      name: "Berges du Rhône",
      pos_lat: 45.75,
      pos_long: 4.84,
      date_begin: daysFromNow(3).toISOString(),
      duration: 90,
      city: "Villeurbanne",
    };

    it("makes the logged-in user the host, whatever user_id says", async () => {
      const user = await createUser(app);
      const other = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "POST", url: "/cleanwalks", headers: { cookie }, payload: { ...body, user_id: other.id } });

      expect(res.statusCode).toBe(201);
      const hosts = await app.prisma.cleanwalkUser.findMany({ where: { isHost: true } });
      expect(hosts.map((h) => h.userId)).toEqual([user.id]);
    });

    it("reuses an existing city instead of creating it twice", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      await app.inject({ method: "POST", url: "/cleanwalks", headers: { cookie }, payload: { ...body, user_id: user.id } });
      await app.inject({ method: "POST", url: "/cleanwalks", headers: { cookie }, payload: { ...body, user_id: user.id } });

      expect(await app.prisma.city.count({ where: { name: "Villeurbanne" } })).toBe(1);
      expect(await app.prisma.cleanwalk.count()).toBe(2);
    });

    it("needs a session", async () => {
      const res = await app.inject({ method: "POST", url: "/cleanwalks", payload: { ...body, user_id: 1 } });

      expect(res.statusCode).toBe(401);
    });

    it("refuses an empty name", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "POST", url: "/cleanwalks", headers: { cookie }, payload: { ...body, name: "", user_id: user.id } });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("lists", () => {
    it("split upcoming and past cleanwalks, in date order", async () => {
      const host = await createUser(app);
      await createCleanwalk(app, host.id, { name: "In 10 days", dateBegin: daysFromNow(10) });
      await createCleanwalk(app, host.id, { name: "In 2 days", dateBegin: daysFromNow(2) });
      await createCleanwalk(app, host.id, { name: "Last month", dateBegin: daysFromNow(-30) });
      await createCleanwalk(app, host.id, { name: "Last week", dateBegin: daysFromNow(-7) });

      const current = await app.inject({ method: "GET", url: "/cleanwalks/current" });
      const past = await app.inject({ method: "GET", url: "/cleanwalks/past" });

      expect(names(current)).toEqual(["In 2 days", "In 10 days"]);
      expect(names(past)).toEqual(["Last week", "Last month"]);
    });

    it("show the next two months on the map", async () => {
      const host = await createUser(app);
      await createCleanwalk(app, host.id, { name: "Next week", dateBegin: daysFromNow(7) });
      await createCleanwalk(app, host.id, { name: "In three months", dateBegin: daysFromNow(90) });

      const res = await app.inject({ method: "GET", url: "/cleanwalks" });

      expect(names(res)).toEqual(["Next week"]);
      expect(res.json()[0].host).toMatchObject({ name: host.name, role: "USER" });
    });

    it("leave out cleanwalks without a host", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      await app.prisma.cleanwalkUser.deleteMany({ where: { cleanwalkId: cleanwalk.id } });

      const res = await app.inject({ method: "GET", url: "/cleanwalks/current" });

      expect(res.json()).toEqual([]);
    });

    it("/me only returns the cleanwalks the user hosts", async () => {
      const { cookie, cleanwalk } = await hostWithCleanwalk({ name: "Mine" });
      const other = await createUser(app);
      const joined = await createCleanwalk(app, other.id, { name: "Joined" });
      const me = await app.prisma.cleanwalkUser.findFirstOrThrow({ where: { cleanwalkId: cleanwalk.id } });
      await app.prisma.cleanwalkUser.create({ data: { userId: me.userId, cleanwalkId: joined.id, nbPerson: 1, isHost: false } });

      const res = await app.inject({ method: "GET", url: "/cleanwalks/me", headers: { cookie } });

      expect(names(res)).toEqual(["Mine"]);
    });
  });

  describe("GET /cleanwalks/:id", () => {
    it("adds up the people of every participant", async () => {
      const { cleanwalk } = await hostWithCleanwalk({ participantCountPublic: true });
      await participant(cleanwalk.id, 3);
      await participant(cleanwalk.id, 2);

      const res = await app.inject({ method: "GET", url: `/cleanwalks/${cleanwalk.id}` });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ participant_count: 6, participant_count_public: true, is_user_participant: false });
    });

    it("tells a logged-in participant they take part", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      const { cookie } = await participant(cleanwalk.id);

      const res = await app.inject({ method: "GET", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie } });

      expect(res.json().is_user_participant).toBe(true);
    });

    it("returns 404 for an unknown cleanwalk", async () => {
      const res = await app.inject({ method: "GET", url: "/cleanwalks/999" });

      expect(res.statusCode).toBe(404);
    });
  });

  describe("joining and leaving", () => {
    it("adds the logged-in user, whatever user_id says", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      const user = await createUser(app);
      const other = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({
        method: "POST",
        url: "/cleanwalks/join",
        headers: { cookie },
        payload: { cleanwalk_id: cleanwalk.id, user_id: other.id, nb_person: 2 },
      });

      expect(res.statusCode).toBe(201);
      const check = await app.inject({ method: "GET", url: `/cleanwalks/check_user_participation?user_id=${user.id}&cleanwalk_id=${cleanwalk.id}` });
      expect(check.json()).toEqual({ is_participant: true, is_host: false, nb_person: 2 });
      expect(await app.prisma.cleanwalkUser.count({ where: { userId: other.id } })).toBe(0);
    });

    it("removes only the logged-in user when leaving", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      const { user, cookie } = await participant(cleanwalk.id);
      const { user: stays } = await participant(cleanwalk.id);

      const res = await app.inject({
        method: "DELETE",
        url: "/cleanwalks/leave",
        headers: { cookie },
        payload: { cleanwalk_id: cleanwalk.id, user_id: stays.id },
      });

      expect(res.statusCode).toBe(200);
      const left = await app.inject({ method: "GET", url: `/cleanwalks/check_user_participation?user_id=${user.id}&cleanwalk_id=${cleanwalk.id}` });
      expect(left.json()).toEqual({ is_participant: false });
      expect(await app.prisma.cleanwalkUser.count({ where: { userId: stays.id } })).toBe(1);
    });

    it("need a session", async () => {
      const join = await app.inject({ method: "POST", url: "/cleanwalks/join", payload: { cleanwalk_id: 1, user_id: 1, nb_person: 1 } });
      const leave = await app.inject({ method: "DELETE", url: "/cleanwalks/leave", payload: { cleanwalk_id: 1, user_id: 1 } });

      expect([join.statusCode, leave.statusCode]).toEqual([401, 401]);
    });
  });

  describe("GET /cleanwalks/:id/users", () => {
    it("lists the participants to the host, by name", async () => {
      const { host, cookie, cleanwalk } = await hostWithCleanwalk();
      const { user } = await participant(cleanwalk.id, 4);
      await app.prisma.user.update({ where: { id: user.id }, data: { name: "Aline" } });

      const res = await app.inject({ method: "GET", url: `/cleanwalks/${cleanwalk.id}/users`, headers: { cookie } });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([
        { id: user.id, name: "Aline", profilePicture: null, nb_person: 4 },
        { id: host.id, name: host.name, profilePicture: null, nb_person: 1 },
      ]);
    });

    it("hides them from a participant who is not the host", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      const { cookie } = await participant(cleanwalk.id);

      const res = await app.inject({ method: "GET", url: `/cleanwalks/${cleanwalk.id}/users`, headers: { cookie } });

      expect(res.statusCode).toBe(403);
    });

    it("returns 404 for an unknown cleanwalk", async () => {
      const user = await createUser(app);
      const cookie = await loginAsUser(app, user.email!);

      const res = await app.inject({ method: "GET", url: "/cleanwalks/999/users", headers: { cookie } });

      expect(res.statusCode).toBe(404);
    });
  });

  describe("PUT and DELETE /cleanwalks/:id", () => {
    it("let the host edit the cleanwalk, and create the new city", async () => {
      const { cookie, cleanwalk } = await hostWithCleanwalk();

      const res = await app.inject({
        method: "PUT",
        url: `/cleanwalks/${cleanwalk.id}`,
        headers: { cookie },
        payload: { name: "Renamed", posLat: 43.3, city: "Marseille" },
      });

      expect(res.statusCode).toBe(200);
      const stored = await app.prisma.cleanwalk.findUniqueOrThrow({ where: { id: cleanwalk.id }, include: { city: true } });
      expect(stored).toMatchObject({ name: "Renamed", posLat: 43.3, city: { name: "Marseille" } });
    });

    // The body is whitelisted: extra fields used to go straight to Prisma.
    it("ignore fields that are not editable", async () => {
      const { cookie, cleanwalk } = await hostWithCleanwalk();

      await app.inject({ method: "PUT", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie }, payload: { id: 999, cityId: 42 } });

      const stored = await app.prisma.cleanwalk.findUniqueOrThrow({ where: { id: cleanwalk.id } });
      expect(stored.cityId).toBe(cleanwalk.cityId);
    });

    it("refuse a participant who is not the host", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      const { cookie } = await participant(cleanwalk.id);

      const put = await app.inject({ method: "PUT", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie }, payload: { name: "Hijacked" } });
      const del = await app.inject({ method: "DELETE", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie } });

      expect([put.statusCode, del.statusCode]).toEqual([403, 403]);
      expect(await app.prisma.cleanwalk.findUnique({ where: { id: cleanwalk.id } })).toMatchObject({ name: cleanwalk.name });
    });

    it("refuse a visitor without a session", async () => {
      const { cleanwalk } = await hostWithCleanwalk();

      const res = await app.inject({ method: "DELETE", url: `/cleanwalks/${cleanwalk.id}` });

      expect(res.statusCode).toBe(401);
    });

    it("let an admin edit and delete any cleanwalk", async () => {
      const { cleanwalk } = await hostWithCleanwalk();
      const admin = await createUser(app, { role: "ADMIN" });
      const cookie = await loginAsAdmin(app, admin.email!);

      const put = await app.inject({ method: "PUT", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie }, payload: { duration: 60 } });
      const del = await app.inject({ method: "DELETE", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie } });

      expect([put.statusCode, del.statusCode]).toEqual([200, 200]);
    });

    it("delete the participants and the chat with the cleanwalk", async () => {
      const { host, cookie, cleanwalk } = await hostWithCleanwalk();
      await participant(cleanwalk.id);
      await app.prisma.cleanwalkChatMessage.create({ data: { cleanwalkId: cleanwalk.id, userId: host.id, user: host.name, text: "Rendez-vous au pont" } });

      const res = await app.inject({ method: "DELETE", url: `/cleanwalks/${cleanwalk.id}`, headers: { cookie } });

      expect(res.json().message).toBe("Cleanwalk deleted successfully");
      expect(await app.prisma.cleanwalk.count()).toBe(0);
      expect(await app.prisma.cleanwalkUser.count()).toBe(0);
      expect(await app.prisma.cleanwalkChatMessage.count()).toBe(0);
    });
  });
});
