import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, type App } from "./helpers.js";

describe("app", () => {
  let app: App;
  beforeAll(async () => { app = await buildTestApp(); });
  afterAll(async () => { await app.close(); });

  it("answers /ping", async () => {
    const res = await app.inject({ method: "GET", url: "/ping" });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("pong\n");
  });

  it("is connected to the migrated test database", async () => {
    const [{ count }] = await app.prisma.$queryRaw<{ count: bigint }[]>`SELECT count(*) FROM _prisma_migrations`;
    expect(Number(count)).toBeGreaterThan(0);
  });
});
