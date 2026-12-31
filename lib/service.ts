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
  if (ended.includes(state) && t.state === "SEARCHING") {
    await q("UPDATE trips SET driver=NULL WHERE id=$1", [t.id]);
    t.driver = null;
  }
  if (ended.includes(state) && t.driver) {
    const [row] = await q(
      `UPDATE trips SET driver_snapshot=(SELECT to_jsonb(d) FROM (SELECT id,name,car,vehicle,lat,lng FROM drivers WHERE id=$1) d) WHERE id=$2 RETURNING driver_snapshot`,
      [t.driver, t.id],
    );
    t.driver_snapshot = row.driver_snapshot;
  }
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
  if (now - new Date(t.search_since).getTime() >= 180000) {
    t.driver = null;
    await q("UPDATE trips SET driver=NULL WHERE id=$1", [t.id]);
    await event(q, t, "CANCELLED_FREE");
    return;
  }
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
 AND (($3 AND secret IS NULL) OR (NOT $3 AND secret IS NOT NULL AND seen>$4)) AND NOT EXISTS(SELECT 1 FROM offers WHERE trip=$5 AND driver=d.id)
 AND d.account IS DISTINCT FROM $8
 AND NOT EXISTS(SELECT 1 FROM trips t WHERE t.driver=d.id AND ${active})
 ORDER BY (lat-$6)^2+((lng-$7)*0.95)^2 FOR UPDATE SKIP LOCKED LIMIT 1`,
    [t.data.city, t.mode, demo, now - 60000, t.id, p.lat, p.lng, t.rider],
  );
  t.driver = d?.id ?? null;
  await q("UPDATE trips SET driver=$1 WHERE id=$2", [t.driver, t.id]);
  if (d)
    await q("INSERT INTO offers VALUES($1,$2,$3)", [t.id, d.id, now + 45000]);
}
async function snapshot(q: Query, t: any, role: string, now: number) {
  const [driver] = ended.includes(t.state)
    ? [t.driver_snapshot]
    : t.state === "SEARCHING" && role !== "driver" && !demo
      ? []
      : await q("SELECT id,name,car,vehicle,lat,lng FROM drivers WHERE id=$1", [
          t.driver,
        ]);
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
    mode: t.mode,
  };
  if (role === "contact") return shared;
  const ride = { ...shared, quote: t.data, mode: t.mode, start: t.start };
  if (role === "driver")
    return {
      ...ride,
      payment: t.payment,
      simulated: !!t.simulation,
      otp: t.state === "ARRIVED" ? t.otp : undefined,
    };
  const incidents = await q(
    "SELECT driver,vehicle,mode,point,extract(epoch from at)::float8*1000 as at FROM incidents WHERE trip=$1 ORDER BY id",
    [t.id],
  );
  return {
    ...ride,
    otp:
      t.start || (demo && t.simulation && t.state === "ARRIVED")
        ? t.otp
        : undefined,
    simulated: !!t.simulation,
    rating: t.rating,
    searchSeconds: Math.max(
      0,
      180 - Math.floor((now - new Date(t.search_since).getTime()) / 1000),
    ),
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
// Progress from timestamps so a serverless instance can resume a demo after a reload.
async function advanceDemo(q: Query, t: any, now: number) {
  if (!["ACCEPTED", "MOVING_TO_PICKUP", "IN_TRIP"].includes(t.state)) return;
  const travelling = t.state === "IN_TRIP";
  const progress = Math.min(
    1,
    Math.max(
      0,
      travelling ? (now - t.start) / 30000 : (now - t.simulation) / 9000,
    ),
  );
  const { pickup, dropoff, path } = t.data;
  const line = travelling
    ? path
    : [
        [pickup.lng - 0.003, pickup.lat + 0.003],
        [pickup.lng, pickup.lat],
      ];
  const step = (line.length - 1) * progress;
  const i = Math.min(line.length - 2, Math.floor(step));
  const [lng, lat] = line[i].map(
    (x: number, j: number) => x + (line[i + 1][j] - x) * (step - i),
  );
  const p = progress === 1 ? (travelling ? dropoff : pickup) : { lng, lat };
  await q("UPDATE drivers SET lat=$1,lng=$2 WHERE id=$3", [
    p.lat,
    p.lng,
    t.driver,
  ]);
  await q("INSERT INTO gps(trip,driver,lat,lng) VALUES($1,$2,$3,$4)", [
    t.id,
    t.driver,
    p.lat,
    p.lng,
  ]);
  if (progress === 1) {
    await event(q, t, travelling ? "COMPLETED" : "ARRIVED");
  } else if (t.state === "ACCEPTED" && progress > 0.15)
    await event(q, t, "MOVING_TO_PICKUP");
}
export const driverOps = [
  "inbox",
  "ping",
  "accept",
  "arrive",
  "offline",
  "finish",
  "decline",
  "release",
  "driverStats",
];
export async function driverLogin(key: string, account?: string) {
  requireThat(!demo, "Driver credentials are disabled in demo mode");
  const session = token();
  await transaction(async (q) => {
    const [driver] = await q(
      "SELECT id FROM drivers WHERE secret=$1 AND account IS NULL FOR UPDATE",
      [hash(key)],
    );
    requireThat(key && driver, "Invalid or already linked driver key");
    if (account) {
      const [google] = await q("SELECT 1 FROM google_accounts WHERE rider=$1", [
        account,
      ]);
      requireThat(google, "Connect Google to your account first");
      await q("UPDATE drivers SET account=$1 WHERE id=$2", [
        account,
        driver.id,
      ]);
      await q("DELETE FROM driver_sessions WHERE driver=$1", [driver.id]);
    } else {
      await q(
        "INSERT INTO driver_sessions VALUES($1,$2,now()+interval '12 hours')",
        [hash(session), driver.id],
      );
    }
  });
  return session;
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
    if (op === "profile") {
      const [trip] = await q(
        "SELECT id FROM trips t WHERE t.rider=$1 AND " + active,
        [rider],
      );
      const saved = await q(
        "SELECT label,city,place FROM saved_places WHERE rider=$1 ORDER BY label",
        [rider],
      );
      return { activeRide: trip?.id, saved };
    }
    if (op === "savePlace" || op === "forgetPlace") {
      const label = z.enum(["Home", "Work"]).parse(body.label);
      if (op === "forgetPlace")
        await q("DELETE FROM saved_places WHERE rider=$1 AND label=$2", [
          rider,
          label,
        ]);
      else {
        const city = z.enum(cityNames).parse(body.city);
        const p = place.parse(body.place);
        requireThat(
          distance(places(city)[0], p) < 50000,
          "Outside the city service area",
        );
        await q(
          "INSERT INTO saved_places VALUES($1,$2,$3,$4) ON CONFLICT(rider,label) DO UPDATE SET city=excluded.city,place=excluded.place",
          [rider, label, city, JSON.stringify(p)],
        );
      }
      return {};
    }
    if (op === "history")
      return q(
        "SELECT t.id,state,created,mode,fee,paid,payment,rating,data->'dropoff'->>'name' AS destination,data->'pickup'->>'name' AS origin,data->mode->'total' AS total FROM trips t JOIN quotes q ON q.id=t.quote WHERE t.rider=$1 ORDER BY created DESC LIMIT 30",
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
    const isDriver = driverOps.includes(op);
    let d;
    if (isDriver && (!demo || key)) {
      [d] = await q(
        "SELECT * FROM drivers WHERE account=$1 OR (account IS NULL AND id IN (SELECT driver FROM driver_sessions WHERE token=$2 AND expires>now())) ORDER BY account NULLS LAST LIMIT 1",
        [rider, hash(key)],
      );
      requireThat(d && !demo, "Sign in as a driver to continue");
      if (op === "driverStats") {
        const [totals] = await q(
          `SELECT COUNT(*)::int AS rides,COALESCE(SUM((q.data->t.mode->>'total')::int),0)::int AS fares,ROUND(AVG(t.rating),1) AS rating FROM trips t JOIN quotes q ON q.id=t.quote WHERE t.driver=$1 AND t.state='COMPLETED'`,
          [d.id],
        );
        return { ...totals, name: d.name, vehicle: d.vehicle, city: d.city };
      }
      if (op === "offline") {
        await q("UPDATE drivers SET seen=NULL WHERE id=$1", [d.id]);
        await q("DELETE FROM driver_sessions WHERE token=$1", [hash(key)]);
        await q("UPDATE offers SET expires=0 WHERE driver=$1 AND expires>$2", [
          d.id,
          now,
        ]);
        return {};
      }
      if (body.point && op === "inbox") {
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
      if (d) {
        // Recover stale offers and match waiting riders even if their tabs closed.
        const waiting = await q(
          base +
            `WHERE t.state='SEARCHING' AND q.data->>'city'=$1 AND (t.driver IS NULL OR t.driver=$2 OR NOT EXISTS(SELECT 1 FROM offers o WHERE o.trip=t.id AND o.driver=t.driver AND o.expires>$3)) ORDER BY t.created LIMIT 8 FOR UPDATE OF t SKIP LOCKED`,
          [d.city, d.id, now],
        );
        for (const trip of waiting) await dispatch(q, trip, now);
      }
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
      if (!t.driver || t.simulation || (d && d.id !== t.driver)) return null;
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
    if (op === "simulate") {
      inState("SEARCHING");
      requireThat(
        demo &&
          t.driver &&
          !t.simulation &&
          now - new Date(t.search_since).getTime() < 180000,
        "Demo driver unavailable",
      );
      await q("UPDATE trips SET simulation=$1,progress=$1 WHERE id=$2", [
        now,
        t.id,
      ]);
      await event(q, t, "ACCEPTED");
      return {};
    }
    if (op === "read") {
      if (demo && t.simulation) await advanceDemo(q, t, now);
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
    if (op === "rate") {
      inState("COMPLETED");
      requireThat(t.rating === null, "Ride already rated");
      await q("UPDATE trips SET rating=$1 WHERE id=$2", [
        z.number().int().min(1).max(5).parse(body.rating),
        t.id,
      ]);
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
      requireThat(!t.simulation, "Automatic demo in progress");
      requireThat(t.driver && body.driver === t.driver, "Assignment changed");
      const [driver] = await q("SELECT * FROM drivers WHERE id=$1 FOR UPDATE", [
        t.driver,
      ]);
      if (op === "release") {
        inState("ACCEPTED", "MOVING_TO_PICKUP", "ARRIVED");
        await event(q, t, "SEARCHING");
        await q(
          "UPDATE trips SET driver=NULL,progress=NULL,best=NULL,search_since=now(),otp=$1,blocked=NULL,attempts=0 WHERE id=$2",
          [otp(), t.id],
        );
        t.driver = null;
        t.search_since = new Date(now);
        await dispatch(q, t, now);
      } else if (op === "accept" || op === "decline") {
        inState("SEARCHING");
        requireThat(
          now - new Date(t.search_since).getTime() < 180000,
          "Search expired",
        );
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
          (demo || now - Number(driver.seen) < 60000) &&
            distance(driver, t.data.pickup) <= 100,
          "Move within 100 m of pickup",
        );
        await event(q, t, "ARRIVED");
      } else {
        inState("IN_TRIP");
        requireThat(
          demo ||
            (now - Number(driver.seen) < 60000 &&
              distance(driver, t.data.dropoff) <= 200),
          "Move within 200 m of the destination with GPS on",
        );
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
          t.search_since = new Date(now);
          t.simulation = null;
          await q(
            "UPDATE trips SET driver=null,otp=$1,progress=null,best=null,simulation=null,search_since=now(),driver_snapshot=NULL WHERE id=$2",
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
