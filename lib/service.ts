import { randomBytes, randomInt, randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { transaction, demo, type Query } from "./db";
import {
  cityNames,
  modes,
  distance,
  ended,
  fare,
  places,
  type Quote,
  type Point,
  type Mode,
} from "./model";
export class Problem extends Error {}
function requireThat(value: unknown, msg: string): asserts value {
  if (!value) throw new Problem(msg);
}
const point = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
const place = point.extend({ name: z.string().trim().min(1).max(120) });
const mode = z.enum(modes);
const quoteInput = z.object({
  city: z.enum(cityNames),
  pickup: place,
  dropoff: place,
});
const token = () => randomBytes(32).toString("hex");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const otp = () => String(randomInt(1000, 10000));
const hasStalled = (t: any, now: number) =>
  ["ACCEPTED", "MOVING_TO_PICKUP"].includes(t.state) &&
  now - t.progress > 150000;
const base = "SELECT t.*,q.data FROM trips t JOIN quotes q ON q.id=t.quote ";
const active =
  " t.state NOT IN ('COMPLETED','CANCELLED_FREE','CANCELLED_PAID') ";
async function quote(rider: string, input: unknown) {
  const { city, pickup, dropoff } = quoteInput.parse(input);
  for (const p of [pickup, dropoff])
    requireThat(
      distance(places(city)[0], p) < 50000,
      "Outside the city service area",
    );
  const direct = distance(pickup, dropoff);
  requireThat(direct >= 250, "Choose locations at least 250 m apart");
  let meters = Math.round(direct * 1.38),
    seconds = Math.round(meters / 5.5),
    path = [
      [pickup.lng, pickup.lat],
      [dropoff.lng, dropoff.lat],
    ],
    estimated = true;
  try {
    const response = await fetch(
      (process.env.ROUTING_URL || "https://router.project-osrm.org") +
        "/route/v1/driving/" +
        path.join(";") +
        "?overview=full&geometries=geojson",
      { signal: AbortSignal.timeout(3500) },
    );
    const route = (await response.json()).routes[0];
    if (route.distance >= 200 && route.geometry.coordinates.length > 1) {
      meters = Math.round(route.distance);
      seconds = Math.round(route.duration);
      path = route.geometry.coordinates;
      estimated = false;
    }
  } catch {}
  requireThat(!estimated || demo, "Routing unavailable. Try again shortly.");
  const data: Quote = {
    id: randomUUID(),
    city,
    pickup,
    dropoff,
    meters,
    seconds,
    path,
    estimated,
    expires: Date.now() + 300000,
    AC: fare(meters, "AC"),
    AUTO: fare(meters, "AUTO"),
    BIKE: fare(meters, "BIKE"),
    NON_AC: fare(meters, "NON_AC"),
  };
  await transaction(async (q) => {
    await q("INSERT INTO riders(id) VALUES($1) ON CONFLICT DO NOTHING", [
      rider,
    ]);
    await q("INSERT INTO quotes VALUES($1,$2,$3)", [
      data.id,
      rider,
      JSON.stringify(data),
    ]);
  });
  return data;
}
async function event(q: Query, t: any, state: string) {
  await q("UPDATE trips SET state=$1 WHERE id=$2", [state, t.id]);
  await q("INSERT INTO events(trip,driver,state) VALUES($1,$2,$3)", [
    t.id,
    t.driver,
    state,
  ]);
  t.state = state;
}
async function dispatch(q: Query, t: any, now: number) {
  if (t.state !== "SEARCHING") return;
  if (
    t.driver &&
    (
      await q(
        "SELECT 1 FROM offers WHERE trip=$1 AND driver=$2 AND expires>$3",
        [t.id, t.driver, now],
      )
    ).length
  )
    return;
  const p = t.data.pickup;
  const [d] = await q(
    `SELECT * FROM drivers d WHERE city=$1 AND $2=ANY(modes) AND ($2<>'AC' OR NOT review)
 AND (($3 AND secret IS NULL) OR seen>$4) AND NOT EXISTS(SELECT 1 FROM offers WHERE trip=$5 AND driver=d.id)
 AND NOT EXISTS(SELECT 1 FROM trips t WHERE t.driver=d.id AND ${active})
 ORDER BY (lat-$6)^2+((lng-$7)*0.95)^2 FOR UPDATE SKIP LOCKED LIMIT 1`,
    [t.data.city, t.mode, demo, now - 60000, t.id, p.lat, p.lng],
  );
  t.driver = d?.id ?? null;
  await q("UPDATE trips SET driver=$1 WHERE id=$2", [t.driver, t.id]);
  if (d)
    await q("INSERT INTO offers VALUES($1,$2,$3)", [t.id, d.id, now + 45000]);
}
async function snapshot(q: Query, t: any, role: string, now: number) {
  const [driver] = await q(
    "SELECT id,name,car,vehicle,lat,lng FROM drivers WHERE id=$1",
    [t.driver],
  );
  const points = (
    await q(
      "SELECT lat,lng FROM gps WHERE trip=$1 AND driver=$2 ORDER BY id DESC LIMIT 100",
      [t.id, t.driver],
    )
  ).reverse();
  const shared = {
    id: t.id,
    state: t.state,
    driver: driver ?? null,
    points,
    pickup: t.data.pickup,
    dropoff: t.data.dropoff,
    path: t.data.path,
  };
  if (role === "contact") return shared;
  const ride = { ...shared, quote: t.data, mode: t.mode, start: t.start };
  if (role === "driver")
    return { ...ride, otp: t.state === "ARRIVED" ? t.otp : undefined };
  const incidents = await q(
    "SELECT driver,vehicle,mode,point,extract(epoch from at)::float8*1000 as at FROM incidents WHERE trip=$1 ORDER BY id",
    [t.id],
  );
  return {
    ...ride,
    otp: t.start ? t.otp : undefined,
    payment: t.payment,
    paid: t.paid,
    remaining: Math.max(0, 151 - Math.floor((now - t.progress) / 1000)),
    free: hasStalled(t, now),
    tip: t.tip,
    ac: t.ac,
    fee: t.fee,
    incidents,
    ticket: !!(await q("SELECT 1 FROM tickets WHERE trip=$1", [t.id])).length,
  };
}
export async function service(
  rider: string,
  key: string,
  raw: unknown,
): Promise<any> {
  const body = z.record(z.string(), z.unknown()).parse(raw);
  const op = z.string().parse(body.op);
  if (op === "quote") return quote(rider, body);
  return transaction(async (q) => {
    const now = Date.now();
    if (op === "track") {
      const [t] = await q(
        base +
          "JOIN shares s ON s.trip=t.id WHERE s.token=$1 AND s.expires>$2 AND " +
          active,
        [hash(z.string().length(64).parse(body.token)), now],
      );
      requireThat(t, "Tracking link expired or ride ended");
      return snapshot(q, t, "contact", now);
    }
    if (op === "history")
      return q(
        "SELECT t.id,state,created,data->'dropoff'->>'name' AS destination FROM trips t JOIN quotes q ON q.id=t.quote WHERE t.rider=$1 ORDER BY created DESC LIMIT 30",
        [rider],
      );
    if (op === "book") {
      const id = z.string().uuid().parse(body.id),
        m = mode.parse(body.mode);
      const [row] = await q(
        "SELECT data FROM quotes WHERE id=$1 AND rider=$2 FOR UPDATE",
        [id, rider],
      );
      requireThat(
        row && row.data[m] && row.data.expires > Date.now(),
        "Quote expired. Refresh the fare.",
      );
      const [t] = await q(
        "INSERT INTO trips(id,rider,quote,mode,state,otp,payment) VALUES($1,$2,$3,$4,'SEARCHING',$5,$6) ON CONFLICT DO NOTHING RETURNING *",
        [
          randomUUID(),
          rider,
          id,
          m,
          otp(),
          z.enum(["cash", "razorpay"]).default("cash").parse(body.payment),
        ],
      );
      requireThat(t, "Check My rides for your existing booking.");
      t.data = row.data;
      await event(q, t, "SEARCHING");
      await dispatch(q, t, now);
      return { id: t.id };
    }
    const isDriver = [
      "inbox",
      "ping",
      "accept",
      "arrive",

      "finish",
      "decline",
    ].includes(op);
    let d;
    if (isDriver && (!demo || key)) {
      [d] = await q("SELECT * FROM drivers WHERE secret=$1", [hash(key)]);
      requireThat(key && d, "Enter a valid driver key");
      if (body.point) {
        const p = point.parse(body.point);
        await q("UPDATE drivers SET lat=$1,lng=$2,seen=$3 WHERE id=$4", [
          p.lat,
          p.lng,
          now,
          d.id,
        ]);
      }
    }
    if (op === "inbox") {
      const [t] = await q(
        base +
          "WHERE " +
          active +
          (d ? " AND t.driver=$1" : " AND t.rider=$1") +
          " FOR UPDATE OF t",
        [d?.id ?? rider],
      );
      if (!t) return null;
      await dispatch(q, t, now);
      if (!t.driver || (d && d.id !== t.driver)) return null;
      return snapshot(q, t, "driver", now);
    }
    const [t] = await q(
      base +
        "WHERE t.id=$1 AND " +
        (d ? "t.driver" : "t.rider") +
        "=$2 FOR UPDATE OF t",
      [z.string().uuid().parse(body.id), d?.id ?? rider],
    );
    requireThat(t, "Ride unavailable");
    const inState = (...states: string[]) =>
      requireThat(
        states.includes(t.state),
        "Action unavailable for this ride state",
      );
    if (op === "read") {
      await dispatch(q, t, now);
      return snapshot(q, t, "rider", now);
    }
    if (op === "verify") {
      inState("ARRIVED");
      requireThat(t.blocked <= now, "Too many attempts. Wait one minute.");
      if (
        t.otp !==
        z
          .string()
          .regex(/^\d{4}$/)
          .parse(body.otp)
      ) {
        await q(
          "UPDATE trips SET attempts=(attempts+1)%5,blocked=$1 WHERE id=$2",
          [t.attempts === 4 ? now + 60000 : 0, t.id],
        );
        return { error: "Incorrect pickup code" };
      }
      await q("UPDATE trips SET start=$1 WHERE id=$2", [now, t.id]);
      await event(q, t, "IN_TRIP");
      return {};
    }
    if (op === "tip") {
      inState("COMPLETED");
      requireThat(t.tip === null, "Tip already recorded");
      await q("UPDATE trips SET tip=$1 WHERE id=$2", [
        z.number().int().min(1).max(1000).parse(body.amount),
        t.id,
      ]);
      return {};
    }
    requireThat(!ended.includes(t.state), "Ride ended");
    if (isDriver) {
      requireThat(t.driver && body.driver === t.driver, "Assignment changed");
      const [driver] = await q("SELECT * FROM drivers WHERE id=$1 FOR UPDATE", [
        t.driver,
      ]);
      if (op === "accept" || op === "decline") {
        inState("SEARCHING");
        requireThat(
          (
            await q(
              "SELECT 1 FROM offers WHERE trip=$1 AND driver=$2 AND expires>$3",
              [t.id, t.driver, now],
            )
          ).length,
          "Offer expired",
        );
        if (op === "decline") {
          await q("UPDATE offers SET expires=0 WHERE trip=$1 AND driver=$2", [
            t.id,
            t.driver,
          ]);
          await dispatch(q, t, now);
        } else {
          requireThat(
            t.mode !== "AC" || !driver.review,
            "Vehicle AC requires review",
          );
          await q("UPDATE trips SET progress=$1,best=$2 WHERE id=$3", [
            now,
            distance(driver, t.data.pickup),
            t.id,
          ]);
          await event(q, t, "ACCEPTED");
        }
      } else if (op === "ping") {
        inState("ACCEPTED", "MOVING_TO_PICKUP", "ARRIVED", "IN_TRIP");
        const p = point.parse(body.point);
        await q("UPDATE drivers SET lat=$1,lng=$2,seen=$3 WHERE id=$4", [
          p.lat,
          p.lng,
          now,
          t.driver,
        ]);
        await q("INSERT INTO gps(trip,driver,lat,lng) VALUES($1,$2,$3,$4)", [
          t.id,
          t.driver,
          p.lat,
          p.lng,
        ]);
        const meters = distance(p, t.data.pickup);
        if (
          ["ACCEPTED", "MOVING_TO_PICKUP"].includes(t.state) &&
          t.best - meters >= 100
        ) {
          await q("UPDATE trips SET progress=$1,best=$2 WHERE id=$3", [
            now,
            meters,
            t.id,
          ]);
          if (t.state === "ACCEPTED") await event(q, t, "MOVING_TO_PICKUP");
        }
      } else if (op === "arrive") {
        inState("ACCEPTED", "MOVING_TO_PICKUP");
        requireThat(
          distance(driver, t.data.pickup) <= 100,
          "Move within 100 m of pickup",
        );
        await event(q, t, "ARRIVED");
      } else {
        inState("IN_TRIP");
        await event(q, t, "COMPLETED");
      }
      return {};
    }
    switch (op) {
      case "cancel":
      case "rematch": {
        inState("SEARCHING", "ACCEPTED", "MOVING_TO_PICKUP", "ARRIVED");
        const stalled = hasStalled(t, now);
        requireThat(
          op !== "rematch" || stalled,
          "Free rematch is not available",
        );
        const fee = t.state === "SEARCHING" || stalled ? 0 : 25;
        requireThat(
          body.fee === fee,
          "Cancellation price changed. Check again.",
        );
        await event(q, t, fee ? "CANCELLED_PAID" : "CANCELLED_FREE");
        await q("UPDATE trips SET fee=$1 WHERE id=$2", [fee, t.id]);
        if (op === "rematch") {
          t.driver = null;
          await q(
            "UPDATE trips SET driver=null,otp=$1,progress=null,best=null WHERE id=$2",
            [otp(), t.id],
          );
          await event(q, t, "SEARCHING");
          await dispatch(q, t, now);
        }
        break;
      }
      case "ac": {
        inState("IN_TRIP");
        requireThat(
          t.mode === "AC" && t.ac === null && now - t.start <= 180000,
          "AC check closed",
        );
        const on = z.boolean().parse(body.on);
        await q("UPDATE trips SET ac=$1,mode=$2 WHERE id=$3", [
          on,
          on ? "AC" : "NON_AC",
          t.id,
        ]);
        if (!on)
          await q("UPDATE drivers SET review=true WHERE id=$1", [t.driver]);
        break;
      }
      case "incident": {
        inState("ACCEPTED", "MOVING_TO_PICKUP", "ARRIVED", "IN_TRIP");
        const p = body.point ? point.parse(body.point) : null;
        await q(
          "INSERT INTO incidents(trip,quote,driver,vehicle,mode,point) SELECT $1,$2,name,vehicle,$3,$4 FROM drivers WHERE id=$5",
          [t.id, t.quote, t.mode, p ? JSON.stringify(p) : null, t.driver],
        );
        break;
      }
      case "share": {
        const value = token();
        await q("INSERT INTO shares VALUES($1,$2,$3)", [
          hash(value),
          t.id,
          now + 7200000,
        ]);
        return { token: value };
      }
      case "help": {
        const points = (
          await q(
            "SELECT lat,lng,at,driver FROM gps WHERE trip=$1 ORDER BY id DESC LIMIT 20",
            [t.id],
          )
        ).reverse();
        const id = randomUUID();
        await q(
          "INSERT INTO tickets(id,trip,payload) VALUES($1,$2,$3) ON CONFLICT(trip) DO NOTHING",
          [
            id,
            t.id,
            JSON.stringify({
              id,
              trip: t.id,
              driver: t.driver,
              priority: "HIGH",
              points,
            }),
          ],
        );
        break;
      }
      default:
        throw new Problem("Unknown action");
    }
    return {};
  });
}
export async function deliver() {
  const url = process.env.OPS_WEBHOOK_URL;
  if (!url) return;
  const [job] = await transaction((q) =>
    q(
      "UPDATE tickets SET retry=$1 WHERE id=(SELECT id FROM tickets WHERE NOT delivered AND retry<$2 ORDER BY created LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *",
      [Date.now() + 30000, Date.now()],
    ),
  );
  if (job) {
    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": job.id,
      },
      body: JSON.stringify(job.payload),
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok)
      await transaction((q) =>
        q("UPDATE tickets SET delivered=true WHERE id=$1", [job.id]),
      );
  }
}
