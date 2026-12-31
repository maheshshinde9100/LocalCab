import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "../lib/service";
import { transaction } from "../lib/db";
import { places } from "../lib/model";
process.env.LOCAL_DB = "memory://";
process.env.ROUTING_URL = "http://127.0.0.1:1";
test("locked fares, stall, rematch, OTP, AC, safety and completion", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const [pickup, dropoff] = places("Pune");
  const call = (op: string, args = {}) => service("test", "", { op, ...args });
  const quote = await call("quote", { pickup, dropoff, city: "Pune" });
  await assert.rejects(
    service("stranger", "", { op: "book", id: quote.id, mode: "AC" }),
  );
  const { id } = await call("book", { id: quote.id, mode: "AC", total: 1 });
  const read = () => call("read", { id });
  let driver = (await read()).driver.id;
  const act = (op: string, args = {}) => call(op, { id, driver, ...args });
  assert.equal((await read()).quote.AC.total, quote.AC.total);
  await assert.rejects(act("tip", { amount: 20 }));
  await act("accept");
  await assert.rejects(act("rematch", { fee: 0 }));
  const stall = () =>
    transaction((q) =>
      q("update trips set progress=progress-151000 where id=$1", [id]),
    );
  await stall();
  await act("ping", { point: { ...pickup, lat: pickup.lat + 0.0025 } });
  assert.equal((await read()).free, true);
  await act("ping", { point: pickup });
  assert.equal((await read()).free, false);
  assert.equal((await read()).state, "MOVING_TO_PICKUP");
  await stall();
  await act("rematch", { fee: 0 });
  const next = await read();
  assert.notEqual(next.driver.id, driver);
  driver = next.driver.id;
  await act("accept");
  await act("ping", { point: pickup });
  await act("arrive");
  assert.ok((await act("verify", { otp: "0000" })).error);
  assert.equal((await read()).otp, undefined);
  await act("verify", { otp: (await call("inbox")).otp });
  await act("ac", { on: false });
  assert.equal((await read()).mode, "NON_AC");
  await assert.rejects(act("ac", { on: true }));
  await act("incident", { point: pickup });
  await assert.rejects(transaction((q) => q("delete from incidents")));
  for (let i = 0; i < 22; i++) await act("ping", { point: dropoff });
  await act("help");
  assert.equal(
    (await transaction((q) => q("select payload from tickets")))[0].payload
      .points.length,
    20,
  );
  const { token } = await act("share");
  assert.equal((await call("track", { token })).otp, undefined);
  await act("finish");
  await assert.rejects(call("track", { token }));
  await act("tip", { amount: 30 });
  assert.equal((await read()).tip, 30);
  await assert.rejects(act("tip", { amount: 30 }));
});

test("automatic demo ride, active ride recovery, rating, immutable history and search timeout", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const [pickup, dropoff] = places("Satara");
  const call = (op: string, args = {}) =>
    service("auto-rider", "", { op, ...args });
  const book = async () => {
    const quote = await call("quote", { pickup, dropoff, city: "Satara" });
    return (await call("book", { mode: "BIKE", id: quote.id })).id;
  };
  const id = await book();
  assert.equal((await call("profile")).activeRide, id);
  await call("simulate", { id });
  await transaction((q) =>
    q("UPDATE trips SET simulation=simulation-12000 WHERE id=$1", [id]),
  );
  const ride = await call("read", { id });
  assert.equal(ride.state, "ARRIVED");
  assert.ok(ride.otp);
  await call("verify", { id, otp: ride.otp });
  await transaction((q) =>
    q("UPDATE trips SET start=start-31000 WHERE id=$1", [id]),
  );
  assert.equal((await call("read", { id })).state, "COMPLETED");
  await assert.rejects(call("rate", { id, rating: 6 }));
  await call("rate", { id, rating: 5 });
  await assert.rejects(call("rate", { id, rating: 2 }));
  await transaction((q) =>
    q("UPDATE drivers SET lat=0 WHERE id=$1", [ride.driver.id]),
  );
  assert.equal((await call("read", { id })).driver.lat, dropoff.lat);
  const [past] = await call("history");
  assert.equal(past.total, ride.quote.BIKE.total);
  assert.equal(past.rating, 5);
  const timedOut = await book();
  await transaction((q) =>
    q(
      "UPDATE trips SET search_since=now()-interval '181 seconds' WHERE id=$1",
      [timedOut],
    ),
  );
  assert.equal((await call("read", { id: timedOut })).state, "CANCELLED_FREE");
  assert.equal((await call("profile")).activeRide, undefined);
});
test("expired quotes, cabin eligibility and fee confirmation", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const [pickup, dropoff] = places("Mumbai");
  const call = (op: string, args = {}) =>
    service("second", "", { op, ...args });
  const quote = () => call("quote", { pickup, dropoff, city: "Mumbai" });
  const expired = await quote();
  await transaction((q) =>
    q("UPDATE quotes SET data=jsonb_set(data,'{expires}','0') WHERE id=$1", [
      expired.id,
    ]),
  );
  await assert.rejects(call("book", { id: expired.id, mode: "AC" }));
  await transaction((q) =>
    q("UPDATE drivers SET modes='{NON_AC}' WHERE id='Mumbai0'"),
  );
  const { id } = await call("book", { id: (await quote()).id, mode: "AC" });
  const { driver } = await call("read", { id });
  assert.equal(driver.id, "Mumbai1");
  await call("accept", { id, driver: driver.id });
  await assert.rejects(call("cancel", { id, fee: 0 }));
  await call("cancel", { id, fee: 25 });
  assert.equal((await call("read", { id })).state, "CANCELLED_PAID");
});

test("AC deadline and share expiry are enforced by the server", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const [pickup, dropoff] = places("Mumbai");
  const call = (op: string, args = {}) =>
    service("deadline", "", { op, ...args });
  const q = await call("quote", { pickup, dropoff, city: "Mumbai" });
  const { id } = await call("book", { id: q.id, mode: "AC" });
  const trip = await call("read", { id });
  const act = (op: string, args = {}) =>
    call(op, { id, driver: trip.driver.id, ...args });
  await act("accept");
  await act("ping", { point: pickup });
  await act("arrive");
  await act("verify", { otp: (await call("inbox")).otp });
  const { token } = await act("share");
  await transaction(async (sql) => {
    await sql("UPDATE trips SET start=start-180001 WHERE id=$1", [id]);
    await sql("UPDATE shares SET expires=0 WHERE trip=$1", [id]);
  });
  await assert.rejects(act("ac", { on: false }));
  await assert.rejects(call("track", { token }));
  assert.equal((await act("read")).mode, "AC");
  await act("finish");
});

test("high priority webhook delivery is retried after an outage", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const { deliver } = await import("../lib/service");
  const original = global.fetch;
  process.env.OPS_WEBHOOK_URL = "http://127.0.0.1:1";
  let sent = 0;
  try {
    global.fetch = async (_, init) => {
      const payload = JSON.parse(String(init?.body));
      assert.equal(payload.priority, "HIGH");
      assert.equal(payload.points.length, 20);
      return new Response(null, { status: ++sent === 1 ? 503 : 200 });
    };
    await deliver();
    await transaction((q) => q("update tickets set retry=0"));
    await deliver();
    await deliver();
    assert.equal(sent, 2);
  } finally {
    global.fetch = original;
    delete process.env.OPS_WEBHOOK_URL;
  }
});
