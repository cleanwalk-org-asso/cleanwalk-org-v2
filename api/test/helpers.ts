import bcrypt from "bcrypt";
import type { LightMyRequestResponse } from "fastify";
import { buildApp } from "../src/app.js";

export type App = Awaited<ReturnType<typeof buildApp>>;

export const PASSWORD = "password123";
// Hashing once keeps the tests fast (bcrypt is slow on purpose).
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

export async function buildTestApp(): Promise<App> {
  const app = await buildApp({ logger: false });
  await app.ready();
  return app;
}

/** Empties every table (except the migration history) and Redis (rate limits). */
export async function resetState(app: App) {
  const tables = await app.prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length > 0) {
    const list = tables.map(({ tablename }) => `"public"."${tablename}"`).join(", ");
    await app.prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
  await app.redis.flushall();
}

type Role = "USER" | "ADMIN" | "ASSOCIATION";

let counter = 0;

/** Creates a user whose password is PASSWORD. */
export async function createUser(
  app: App,
  data: { role?: Role; name?: string; email?: string | null; password?: string | null } = {},
) {
  counter += 1;
  const role = data.role ?? "USER";
  const user = await app.prisma.user.create({
    data: {
      role,
      name: data.name ?? `${role.toLowerCase()} ${counter}`,
      email: data.email === undefined ? `${role.toLowerCase()}${counter}@example.test` : data.email,
      password: data.password === undefined ? passwordHash : data.password,
    },
  });
  if (role === "ASSOCIATION") {
    await app.prisma.organization.create({ data: { userId: user.id } });
  }
  return user;
}

/** "name=value; name2=value2" from a response's Set-Cookie headers. */
export function cookieHeader(res: LightMyRequestResponse) {
  return res.cookies
    .filter((c) => c.value !== "")
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
}

export function cookieValue(res: LightMyRequestResponse, name: string) {
  return res.cookies.find((c) => c.name === name)?.value;
}

/** Logs in through POST /auth/login and returns the session cookies. */
export async function loginAsUser(app: App, email: string, password = PASSWORD) {
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
  if (res.statusCode !== 200) throw new Error(`User login failed: ${res.statusCode} ${res.body}`);
  return cookieHeader(res);
}

/** Logs in through POST /admin/login and returns the admin cookie. */
export async function loginAsAdmin(app: App, email: string, password = PASSWORD) {
  const res = await app.inject({ method: "POST", url: "/admin/login", payload: { email, password } });
  if (res.statusCode !== 200) throw new Error(`Admin login failed: ${res.statusCode} ${res.body}`);
  return cookieHeader(res);
}

const DAY = 24 * 60 * 60 * 1000;

/** A date `days` days from now (negative for the past). */
export function daysFromNow(days: number) {
  return new Date(Date.now() + days * DAY);
}

/** Creates a cleanwalk hosted by `hostId`, starting in 7 days unless told otherwise. */
export async function createCleanwalk(
  app: App,
  hostId: number,
  data: { name?: string; dateBegin?: Date; duration?: number; participantCountPublic?: boolean } = {},
) {
  counter += 1;
  const city = await app.prisma.city.upsert({ where: { id: 1 }, update: {}, create: { name: "Lyon" } });
  return app.prisma.cleanwalk.create({
    data: {
      name: data.name ?? `Cleanwalk ${counter}`,
      posLat: 45.76,
      posLong: 4.83,
      dateBegin: data.dateBegin ?? daysFromNow(7),
      duration: data.duration ?? 120,
      description: "",
      address: "Quai Claude Bernard",
      participantCountPublic: data.participantCountPublic ?? false,
      cityId: city.id,
      participants: { create: { userId: hostId, nbPerson: 1, isHost: true } },
    },
  });
}
