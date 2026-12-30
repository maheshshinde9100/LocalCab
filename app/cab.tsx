"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  CarFront,
  ChevronDown,
  ChevronRight,
  Clock3,
  History,
  LockKeyhole,
  LocateFixed,
  MapPin,
  Navigation,
  ShieldCheck,
  Snowflake,
  Wind,
  X,
  Printer,
  Share2,
  AlertTriangle,
  Route,
  Menu,
} from "lucide-react";
import {
  places,
  ended,
  money,
  type Ride,
  type Quote,
  type Mode,
  type Place,
  type Point,
  type City,
} from "@/lib/model";
import Street from "./map";
async function api(op: string, args: object = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, ...args }),
  });
  const v = await res.json();
  if (!res.ok) throw new Error(v.error || v.data?.error || "Please retry");
  return v.data;
}
const gps = () =>
  new Promise<Point>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(Error("Location unavailable. Check browser permissions.")),
      { timeout: 5000, maximumAge: 10000, enableHighAccuracy: true },
    ),
  );
const label = (m: Mode) => (m === "AC" ? "AC Cab" : "Non-AC Cab");
const time = (n: number | null) =>
  n
    ? new Date(n).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"
    : "Not started";
const coords = (p: Point) => p.lat.toFixed(6) + ", " + p.lng.toFixed(6);
const titles: Record<string, string> = {
  SEARCHING: "Finding your cab",
  ACCEPTED: "Cab assigned",
  MOVING_TO_PICKUP: "On the way",
  ARRIVED: "Your cab is here",
  IN_TRIP: "On your way",
  COMPLETED: "Ride complete",
  CANCELLED_FREE: "Cancelled for free",
  CANCELLED_PAID: "Ride cancelled",
};
function fareRows(q: Quote, m: Mode) {
  const f = q[m];
  return [
    ["Base fare", f.base],
    ["Distance · " + money(f.rate) + "/km", f.travel],
    ["Estimated waiting", f.waiting],
    ["Tax · 5%", f.tax],
    ["Total", f.total],
  ] as const;
}
function Breakdown({ q, m }: { q: Quote; m: Mode }) {
  return (
    <div className="breakdown">
      {fareRows(q, m).map(([name, value]) => (
        <div key={name}>
          {name}
          <strong>{money(value)}</strong>
        </div>
      ))}
    </div>
  );
}
function receipt(r: Ride) {
  return [
    "Trip " + r.id,
    "Pickup code " + r.otp,
    r.driver?.name,
    r.driver?.vehicle,
    time(r.start),
    r.quote.pickup.name + " → " + r.quote.dropoff.name,
    label(r.mode),
    ...fareRows(r.quote, r.mode).map(([k, v]) => k + "   " + money(v)),
    "Quote " + r.quote.id,
  ].join("\n");
}
export default function Cab({
  page = "book",
  id = "",
}: {
  page?: string;
  id?: string;
}) {
  const [city, setCity] = useState<City>("Pune"),
    [a, setA] = useState<Place>(places("Pune")[0]),
    [b, setB] = useState<Place>(places("Pune")[1]),
    [m, mode] = useState<Mode>("AC");
  const [q, quote] = useState<Quote>(),
    [r, ride] = useState<Ride | null>(null),
    [now, tick] = useState(0),
    [busy, setBusy] = useState(false),
    [err, error] = useState(""),
    [modal, show] = useState(""),
    [query, search] = useState(""),
    [share, setShare] = useState(""),
    [demo, setDemo] = useState<boolean>(),
    [code, otp] = useState(""),
    [key, setKey] = useState(""),
    [online, ready] = useState(false),
    [refresh, reload] = useState(0),
    [history, list] = useState<
      { id: string; state: string; destination: string; created: string }[]
    >([]),
    [offline, setOffline] = useState(false);
  const driver = page === "driver",
    contact = page === "track",
    book = page === "book",
    print = page === "dispute";
  const active = r && !ended.includes(r.state),
    ttl = q ? Math.max(0, Math.ceil((q.expires - now) / 1000)) : 0;
  const editing = modal === "Pickup" || modal === "Destination";
  const fail = (e: unknown) =>
    error(e instanceof Error ? e.message : "Connection failed");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    error("");
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 1000);
    if (!contact)
      api("init")
        .then((v) => {
          setDemo(v.demo);
          if (v.demo) ready(true);
          if (page === "rides") api("history").then(list).catch(fail);
        })
        .catch(fail);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!book || demo === undefined) return;
    let stale = false;
    quote(undefined);
    error("");
    api("quote", { city, pickup: a, dropoff: b })
      .then((v) => {
        if (!stale) {
          tick(Date.now());
          quote(v);
        }
      })
      .catch((e) => {
        if (!stale) fail(e);
      });
    return () => {
      stale = true;
    };
  }, [demo, a, b, refresh]);
  useEffect(() => {
    if (!id) return;
    const stream = new EventSource(
      "/api?" + (contact ? "token=" : "id=") + encodeURIComponent(id),
    );
    stream.onmessage = (e) => {
      const v = JSON.parse(e.data);
      setOffline(false);
      if (v.error) {
        error(v.error);
        ride(null);
        stream.close();
        return;
      }
      ride(v);
      if (ended.includes(v.state)) stream.close();
      if (!contact && !print) {
        try {
          if (!ended.includes(v.state))
            localStorage.setItem("receipt", receipt(v));
          else if (localStorage.getItem("receipt")?.startsWith("Trip " + v.id))
            localStorage.removeItem("receipt");
        } catch {
          error("Offline receipt storage unavailable");
        }
      }
    };
    stream.onerror = () => setOffline(true);
    return () => stream.close();
  }, [id]);
  const current = useRef(r);
  current.current = r;
  useEffect(() => {
    if (!driver || !online) return;
    let stop = false,
      t: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const p = demo ? undefined : await gps();
        const v = current.current;
        if (p && v?.driver && v.state !== "SEARCHING")
          await api("ping", { id: v.id, driver: v.driver.id, point: p }).catch(
            () => {},
          );
        const next = await api("inbox", { point: p });
        if (!stop) {
          ride(next);
          if (!next) current.current = null;
        }
      } catch (e) {
        if (!stop) fail(e);
      }
      if (!stop) t = setTimeout(poll, 3000);
    }
    poll();
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [online, demo]);
  function action(op: string, args: object = {}) {
    return run(async () => {
      const result = await api(op, {
        id: r?.id,
        driver: r?.driver?.id,
        ...args,
      });
      if (op === "share") {
        setShare(location.origin + "/track/" + result.token);
        return;
      }
      if (op === "verify") otp("");
      show(op === "help" ? "support" : "");
      ride(driver ? await api("inbox") : await api("read", { id }));
    });
  }
  function pick(p: Place) {
    (modal === "Pickup" ? setA : setB)(p);
    show("");
    search("");
  }
  const pickup = r?.quote?.pickup || (r as any)?.pickup || a,
    drop = r?.quote?.dropoff || (r as any)?.dropoff || b;
  const details = r && r.quote;
  const routeInfo = (quote: Quote) => (
    <div className="meta">
      <Route size={16} />
      {(quote.meters / 1000).toFixed(1)} km <span>·</span>
      <Clock3 size={15} />
      {Math.ceil(quote.seconds / 60)} min {quote.estimated ? "estimate" : ""}
    </div>
  );
  const ridesLink = (
    <a href="/rides">
      <History size={19} />
      My rides
    </a>
  );
  const driverLink = (
    <a href="/driver" target="_blank">
      <CarFront size={19} />
      Driver view
    </a>
  );
  return (
    <>
      <header>
        <a className="brand" href="/">
          <img src="/icon.svg" width="37" alt="" />
          LocalCab
        </a>
        {!contact && (
          <>
            <nav>
              <a href="/" className={book ? "selected" : ""}>
                <Navigation size={17} />
                Book a ride
              </a>
              {ridesLink}
              {driverLink}
            </nav>
            <div className="right">
              {book && (
                <label className="city">
                  <MapPin size={18} />
                  {city}
                  <ChevronDown size={15} />
                  <select
                    aria-label="City"
                    value={city}
                    onChange={(e) => {
                      const c = e.target.value as City;
                      setCity(c);
                      setA(places(c)[0]);
                      setB(places(c)[1]);
                    }}
                  >
                    <option>Pune</option>
                    <option>Mumbai</option>
                  </select>
                </label>
              )}
              <button
                className="avatar"
                aria-label="Menu"
                onClick={() => show("Menu")}
              >
                <Menu size={21} />
              </button>
            </div>
          </>
        )}
      </header>
      <main className={print ? "print" : ""}>
        {!print && (
          <Street
            a={pickup}
            b={drop}
            driver={r?.driver}
            points={r?.points}
            path={details?.path || (r as any)?.path || q?.path}
            onPick={book && editing ? pick : undefined}
          />
        )}
        <article aria-busy={busy} inert={busy}>
          {err && (
            <div className="error" role="alert">
              {err}
              <button aria-label="Dismiss" onClick={() => error("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {offline && <p>Reconnecting · Showing last known details</p>}
          {book && (
            <>
              <h1>
                Book a ride<span>.</span>
              </h1>
              <div className="fields">
                {[a, b].map((v, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      search("");
                      show(i ? "Destination" : "Pickup");
                    }}
                  >
                    <i />
                    <div>
                      <small>{i ? "Drop-off" : "Pickup"}</small>
                      <strong>{v.name}</strong>
                    </div>
                  </button>
                ))}
                <button
                  className="swap"
                  aria-label="Swap locations"
                  onClick={() => {
                    setA(b);
                    setB(a);
                  }}
                >
                  <ArrowUpDown size={18} />
                </button>
              </div>
              <div className="sub">
                <h2>Choose your ride</h2>
                {q && routeInfo(q)}
              </div>
              {(["AC", "NON_AC"] as Mode[]).map((type, i) => (
                <button
                  key={type}
                  aria-pressed={type === m}
                  className={"choice " + (type === m ? "chosen" : "")}
                  onClick={() => mode(type)}
                >
                  <img src="/cab.svg" alt="" className={i ? "silver" : ""} />
                  <div>
                    <strong>{label(type)}</strong>
                    <small>
                      {i ? <Wind size={15} /> : <Snowflake size={15} />}
                      {i ? "Natural air" : "Air conditioned"}
                    </small>
                  </div>
                  <b>{q ? money(q[type].total) : "…"}</b>
                  <em />
                </button>
              ))}
              <div className="fare">
                <span>
                  <LockKeyhole size={15} />
                  {!q
                    ? "Getting fare"
                    : ttl
                      ? "Locked for " +
                        Math.floor(ttl / 60) +
                        ":" +
                        String(ttl % 60).padStart(2, "0")
                      : "Quote expired"}
                </span>
                <button disabled={!q} onClick={() => show("Fare details")}>
                  Fare details
                  <ChevronRight size={16} />
                </button>
              </div>
              {q && ttl ? (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const data = await api("book", { id: q.id, mode: m });
                      location.assign("/trip/" + data.id);
                    })
                  }
                >
                  Book {label(m)} · {money(q[m].total)} <ArrowRight />
                </button>
              ) : (
                <button className="primary" onClick={() => reload(refresh + 1)}>
                  {!q && !err ? "Calculating fare…" : "Refresh fare"}
                </button>
              )}
              <footer>
                <ShieldCheck size={17} />
                Free rematch after 150s without progress
              </footer>
            </>
          )}
          {page === "rides" && (
            <>
              <h1>My rides</h1>
              {!history.length && <p>No rides on this browser yet.</p>}
              {history.map((v) => (
                <a className="item" href={"/trip/" + v.id} key={v.id}>
                  {v.destination} · {titles[v.state]}
                  <small>{time(Date.parse(v.created))}</small>
                </a>
              ))}
              <a className="primary" href="/">
                Book a ride
              </a>
            </>
          )}
          {driver && (
            <>
              <h1>Driver view</h1>
              {demo ? (
                <p>Demo · Simulate your booking in this tab.</p>
              ) : (
                <>
                  {online ? (
                    <button
                      className="item"
                      onClick={() => {
                        ready(false);
                        ride(null);
                      }}
                    >
                      Stop sharing location
                    </button>
                  ) : (
                    <>
                      <input
                        type="password"
                        value={key}
                        placeholder="Driver access key"
                        onChange={(e) => setKey(e.target.value)}
                      />
                      <button
                        className="primary"
                        onClick={() =>
                          run(async () => {
                            await api("inbox", { key, point: await gps() });
                            ready(true);
                          })
                        }
                      >
                        Go online with GPS
                      </button>
                    </>
                  )}
                </>
              )}
              {online && !r && <p>Waiting for a ride…</p>}
            </>
          )}
          {contact && <small>Shared ride · Read only</small>}
          {!r && id && !err && <p>Connecting to ride…</p>}
          {r && (
            <>
              <h1>{print ? "Dispute summary" : titles[r.state]}</h1>
              <p>
                {pickup.name} → {drop.name}
              </p>
              {details && routeInfo(details)}
              {r.driver && (
                <div className="person">
                  <img src="/cab.svg" width="82" alt="" />
                  <div>
                    <strong>
                      {r.driver.name} · {r.driver.vehicle}
                    </strong>
                    <small>
                      {r.driver.car} {r.mode && " · " + label(r.mode)}
                    </small>
                  </div>
                </div>
              )}
              {contact && r.driver && <p>Last position · {coords(r.driver)}</p>}
              {driver && (
                <>
                  {r.state === "SEARCHING" && (
                    <>
                      <button
                        className="primary"
                        onClick={() => action("accept")}
                      >
                        Accept request
                      </button>
                      <button
                        className="item"
                        onClick={() => action("decline")}
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {["ACCEPTED", "MOVING_TO_PICKUP"].includes(r.state) && (
                    <>
                      {demo && (
                        <button
                          className="item"
                          onClick={() => action("ping", { point: pickup })}
                        >
                          Simulate drive to pickup
                        </button>
                      )}
                      <button
                        className="primary"
                        onClick={() => action("arrive")}
                      >
                        Mark arrived
                      </button>
                    </>
                  )}
                  {r.state === "ARRIVED" && (
                    <>
                      <input
                        placeholder="Rider OTP"
                        inputMode="numeric"
                        maxLength={4}
                        value={code}
                        onChange={(e) => otp(e.target.value)}
                      />
                      <button
                        className="primary"
                        onClick={() => action("verify", { otp: code })}
                      >
                        Verify & start ride
                      </button>
                    </>
                  )}
                  {r.state === "IN_TRIP" && (
                    <>
                      {demo && (
                        <button
                          className="item"
                          onClick={() => action("ping", { point: drop })}
                        >
                          Simulate drive to drop-off
                        </button>
                      )}
                      <button
                        className="primary"
                        onClick={() => action("finish")}
                      >
                        Complete ride
                      </button>
                    </>
                  )}
                </>
              )}
              {page === "trip" && (
                <>
                  {active && r.state !== "IN_TRIP" && (
                    <div className="sub">
                      <h2>Pickup OTP</h2>
                      <b className="otp">{r.otp}</b>
                    </div>
                  )}
                  {r.state === "IN_TRIP" &&
                    r.ac === null &&
                    r.mode === "AC" &&
                    now - (r.start || 0) <= 180000 && (
                      <section className="check">
                        <h2>Is the AC running?</h2>
                        <button
                          className="item"
                          onClick={() => action("ac", { on: true })}
                        >
                          Yes, it’s on
                        </button>
                        <button
                          className="item"
                          onClick={() => action("ac", { on: false })}
                        >
                          No · Reduce to {money(r.quote.NON_AC.total)}
                        </button>
                      </section>
                    )}
                  {r.ac === false && (
                    <p>Non-AC price applied. Vehicle flagged for review.</p>
                  )}
                  {active && (
                    <>
                      {r.free ? (
                        <button
                          className="primary"
                          onClick={() => action("rematch", { fee: 0 })}
                        >
                          Cancel free & rematch
                        </button>
                      ) : (
                        ["ACCEPTED", "MOVING_TO_PICKUP"].includes(r.state) && (
                          <p>
                            Free rematch in {r.remaining}s if the cab makes no
                            progress.
                          </p>
                        )
                      )}
                      {demo && (
                        <a className="item" href="/driver" target="_blank">
                          Open demo driver ↗
                        </a>
                      )}
                      <button className="item" onClick={() => show("Safety")}>
                        <ShieldCheck />
                        Safety & sharing
                      </button>
                      {r.state !== "SEARCHING" && (
                        <button
                          className="item"
                          onClick={() =>
                            run(async () => {
                              const point = await gps().catch(() => null);
                              await api("incident", { id, point });
                              ride(await api("read", { id }));
                              show("Incident saved");
                            })
                          }
                        >
                          <AlertTriangle />
                          Driver asked for extra
                        </button>
                      )}
                      <button
                        className="item urgent"
                        onClick={() => action("help")}
                        disabled={busy || r.ticket}
                      >
                        {r.ticket
                          ? "High-priority ticket opened"
                          : "Escalate to support"}
                      </button>
                      {r.state !== "IN_TRIP" && (
                        <button
                          className="item"
                          onClick={() =>
                            action("cancel", {
                              fee: r.free || r.state === "SEARCHING" ? 0 : 25,
                            })
                          }
                        >
                          Cancel ride ·{" "}
                          {r.free || r.state === "SEARCHING" ? "Free" : "₹25"}
                        </button>
                      )}
                    </>
                  )}
                  {r.state === "COMPLETED" &&
                    (r.tip ? (
                      <p>Cash tip recorded · {money(r.tip)}</p>
                    ) : (
                      <>
                        <h2>Optional cash tip</h2>
                        <div className="tips">
                          {[20, 30, 50].map((n) => (
                            <button
                              key={n}
                              onClick={() => action("tip", { amount: n })}
                            >
                              {money(n)}
                            </button>
                          ))}
                        </div>
                      </>
                    ))}
                  {r.state.startsWith("CANCELLED") && (
                    <p>Cancellation fee · {money(r.fee)}</p>
                  )}
                  <a className="item" href={"/dispute/" + id}>
                    <Printer size={19} />
                    Printable dispute summary ({r.incidents.length})
                  </a>
                  {!active && (
                    <a className="primary" href="/">
                      Book another ride
                    </a>
                  )}
                </>
              )}
              {details && (
                <>
                  <h2>
                    {label(r.mode)} ·{" "}
                    {r.state.startsWith("CANCELLED")
                      ? "Quoted fare"
                      : "Cash fare"}
                  </h2>
                  <Breakdown q={details} m={r.mode} />
                </>
              )}
              {print && details && (
                <>
                  <p>
                    Trip {id}
                    <br />
                    Quote {details.id}
                    <br />
                    Started {time(r.start)}
                    <br />
                    Pickup {coords(pickup)}
                    <br />
                    Drop-off {coords(drop)}
                  </p>
                  {r.ac === false && (
                    <>
                      <h2>Original AC quote</h2>
                      <Breakdown q={details} m="AC" />
                    </>
                  )}
                  <h2>Extra cash reports</h2>
                  {!r.incidents.length && <p>No reports recorded.</p>}
                  {r.incidents.map((v) => (
                    <p key={v.at}>
                      {time(v.at)} · {v.driver} · {v.vehicle} · {label(v.mode)}{" "}
                      · {v.point ? coords(v.point) : "GPS unavailable"}
                    </p>
                  ))}
                  <button className="primary" onClick={() => window.print()}>
                    Print summary
                  </button>
                </>
              )}
            </>
          )}
          {modal && (
            <aside>
              <div className="sub">
                <h2>{modal}</h2>
                <button aria-label="Close" onClick={() => show("")}>
                  <X />
                </button>
              </div>
              {editing && (
                <>
                  <input
                    autoFocus
                    placeholder={"Search " + city + " stops"}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <button
                    className="item"
                    onClick={() =>
                      run(async () =>
                        pick({ ...(await gps()), name: "Current location" }),
                      )
                    }
                  >
                    <LocateFixed size={18} />
                    Use current location
                  </button>
                  {places(city)
                    .filter((p) =>
                      p.name.toLowerCase().includes(query.toLowerCase()),
                    )
                    .map((p) => (
                      <button
                        key={p.name}
                        className="item"
                        onClick={() => pick(p)}
                      >
                        <MapPin size={17} />
                        {p.name}
                      </button>
                    ))}
                  <p>
                    Tap the map to place a pin when live streets are available.
                  </p>
                </>
              )}
              {modal === "Menu" && (
                <>
                  <div className="menu">
                    {ridesLink}
                    {driverLink}
                    <a href="/">Book a ride</a>
                  </div>
                  <p>
                    {demo ? "Local demo · Test drivers only" : "Live dispatch"}{" "}
                    · Cash payments
                  </p>
                </>
              )}
              {modal === "Fare details" && q && (
                <>
                  <Breakdown q={q} m={m} />
                  <p>
                    Cash payment. Cancellation after acceptance costs ₹25. If
                    your driver stalls for over 150 seconds before arrival, you
                    can rematch for free.
                  </p>
                </>
              )}
              {modal === "Safety" && (
                <>
                  <p>
                    Share read-only tracking for up to two hours or until this
                    ride ends.
                  </p>
                  <button className="item" onClick={() => action("share")}>
                    <Share2 size={18} />
                    Create tracking link
                  </button>
                  {share && (
                    <>
                      <input
                        readOnly
                        value={share}
                        onFocus={(e) => e.target.select()}
                      />
                      <button
                        className="item"
                        onClick={() =>
                          run(async () => {
                            await navigator.clipboard.writeText(share);
                            show("Link copied");
                          })
                        }
                      >
                        Copy link
                      </button>
                    </>
                  )}
                  <button className="primary" onClick={() => action("help")}>
                    Escalate to support
                  </button>
                </>
              )}
              {modal === "support" && (
                <p>
                  High-priority ticket saved with recent driver positions.{" "}
                  {demo
                    ? "Demo mode. No live response guaranteed."
                    : "Delivery to operations is queued."}
                </p>
              )}
              {modal === "Incident saved" && (
                <p>
                  Extra cash request recorded.{" "}
                  {r?.incidents.at(-1)?.point
                    ? "Location attached."
                    : "GPS unavailable."}{" "}
                  See the printable dispute summary.
                </p>
              )}
              {err && <p role="alert">{err}</p>}
            </aside>
          )}
        </article>
      </main>
    </>
  );
}
