import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema } from "../lib/schema";
import { places } from "../lib/model";
import type { Query } from "../lib/db";

test("production dispatch, driver credentials, reassignment, GPS gates and stats", async () => {
  assert.ok(!process.env.DATABASE_URL);
  // Exercise non-demo policy against an isolated database with no seeded drivers.
  const db = new PGlite("memory://");
  await db.exec(schema);
  const tx = async <T>(fn: (q: Query) => Promise<T>) =>
    db.transaction((t) => fn(async (s, p) => (await t.query(s, p)).rows));
  Object.assign(globalThis, { cabDb: Promise.resolve(tx) });
  process.env.DATABASE_URL = "postgresql://unused.invalid/test";
  process.env.DEMO_MODE = "false";
  const { service, driverLogin } = await import("../lib/service");
  const { googleSession } = await import("../lib/google");
  const { identify } = await import("../lib/auth");
  const [pickup, dropoff] = places("Pune");
  const original = global.fetch;
  global.fetch = async () =>
    Response.json({
      routes: [
        {
          distance: 3000,
          duration: 500,
          geometry: {
            coordinates: [
              [pickup.lng, pickup.lat],
              [dropoff.lng, dropoff.lat],
            ],
          },
        },
      ],
    });
  try {
    const rider = (op: string, args = {}) =>
      service("test", "", { op, ...args });
    const quote = await rider("quote", { city: "Pune", pickup, dropoff });
    const { id } = await rider("book", { id: quote.id, mode: "AUTO" });
    await assert.rejects(rider("inbox"));
    await assert.rejects(rider("simulate", { id }));
    for (const name of ["a", "b"])
      await db.query(
        "INSERT INTO drivers(id,name,vehicle,car,city,lat,lng,modes,secret) VALUES($1,$1,$1,'Auto','Pune',0,0,'{AUTO}',$2)",
        [name, createHash("sha256").update(name).digest("hex")],
      );
    const account = await identify(
      await googleSession({
        sub: "linked-driver",
        email: "driver@example.com",
        email_verified: true,
      }),
    );
    await assert.rejects(driverLogin("unknown"));
    const session = await driverLogin("a");
    await driverLogin("b", account.id);
    await assert.rejects(driverLogin("b"));
    const a = (op: string, args = {}) =>
      service("guest", session, { op, driver: "a", id, ...args });
    const b = (op: string, args = {}) =>
      service(account.id, "", { op, driver: "b", id, ...args });
    assert.equal((await a("inbox", { point: pickup })).id, id);
    assert.equal((await rider("read", { id })).driver, null);
    await assert.rejects(b("accept"));
    await a("accept");
    assert.equal(await b("inbox", { point: dropoff }), null);
    await a("release");
    await a("offline");
    await assert.rejects(a("inbox", { point: pickup }));
    assert.equal((await b("inbox")).id, id);
    await b("accept");
    await assert.rejects(b("arrive"));
    await b("ping", { point: pickup });
    await b("arrive");
    await rider("verify", { id, otp: (await b("inbox")).otp });
    await assert.rejects(b("finish"));
    await b("ping", { point: dropoff });
    await b("finish");
    await rider("rate", { id, rating: 4 });
    const stats = await b("driverStats");
    assert.equal(stats.rides, 1);
    assert.equal(stats.fares, quote.AUTO.total);
    assert.equal(Number(stats.rating), 4);
    await b("offline");
    assert.equal(
      (await db.query("SELECT 1 FROM drivers WHERE seen IS NOT NULL")).rows
        .length,
      0,
    );
  } finally {
    global.fetch = original;
    await db.close();
  }
});
