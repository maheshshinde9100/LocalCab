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
import { Account, Checkout, CityPicker, type User } from "./controls";
import { cityNames, modes, distance } from "@/lib/model";
import Street from "./map";
import { Profile, Information, Rating, type Saved } from "./pages";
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
const label = (m: Mode) =>
  ({ AC: "AC Cab", NON_AC: "Non-AC Cab", AUTO: "Auto", BIKE: "Bike" })[m];
const time = (n: number | null) =>
  n
    ? new Date(n).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"
    : "Not started";
const coords = (p: Point) => p.lat.toFixed(6) + ", " + p.lng.toFixed(6);
const titles: Record<string, string> = {
  SEARCHING: "Finding a driver",
  ACCEPTED: "Driver assigned",
  MOVING_TO_PICKUP: "On the way",
  ARRIVED: "Your driver is here",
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
    r.otp ? "Verified ride code " + r.otp : "Awaiting rider verification",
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
  const [user, setUser] = useState<User | null>(null),
    [payments, setPayments] = useState<string | null>(null),
    [payment, setPayment] = useState("cash"),
    [position, setPosition] = useState<Point>(),
    [locError, setLocError] = useState(""),
    [tracking, setTracking] = useState(0);
  const changed = useRef(false);
  const [google, setGoogle] = useState(false),
    [support, setSupport] = useState(false),
    [saved, setSaved] = useState<Saved[]>([]),
    [activeId, setActiveId] = useState("");
  const info = ["safety", "about", "help"].includes(page);
  async function loadProfile() {
    const profile = await api("profile");
    setSaved(profile.saved);
    setActiveId(profile.activeRide || "");
  }
  function draft(city: City, a: Place, b: Place, m: Mode) {
    sessionStorage.setItem(
      "booking",
      JSON.stringify({ city, a, b, m, payment, expires: Date.now() + 600000 }),
    );
  }
  function googleLogin() {
    if (book) {
      try {
        draft(city, a, b, m);
      } catch {}
    }
    location.assign(
      "/api/auth/google?next=" + encodeURIComponent(location.pathname),
    );
  }
  function chooseSaved(p: Saved) {
    const stops = places(p.city);
    const other = stops.find((v) => distance(v, p.place) >= 250) || stops[0];
    if (!book) {
      draft(p.city, other, p.place, m);
      location.assign("/");
      return;
    }
    if (p.city !== city) {
      setCity(p.city);
      (modal === "Pickup" ? setB : setA)(other);
    }
    pick(p.place);
  }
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
    [stats, setStats] = useState<{
      name: string;
      vehicle: string;
      city: string;
      rides: number;
      fares: number;
      rating: string | null;
    }>(),
    [online, ready] = useState(false),
    [refresh, reload] = useState(0),
    [history, list] = useState<
      {
        id: string;
        state: string;
        destination: string;
        origin: string;
        mode: Mode;
        total: number;
        fee: number;
        payment: string;
        paid: boolean;
        created: string;
      }[]
    >([]),
    [offline, setOffline] = useState(false);
  const driver = page === "driver",
    contact = page === "track",
    book = page === "book",
    print = page === "dispute";
  const active = r && !ended.includes(r.state),
    ttl = q ? Math.max(0, Math.ceil((q.expires - now) / 1000)) : 0;
  const [nearby, results] = useState<Place[]>([]),
    [lookup, hint] = useState("");
  useEffect(() => {
    results([]);
    hint("");
    if (query.trim().length < 3 || !["Pickup", "Destination"].includes(modal))
      return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      hint("Searching nearby addresses…");
      try {
        const res = await fetch(
          "/api/places?" + new URLSearchParams({ q: query, city }),
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error();
        const rows = await res.json();
        if (!controller.signal.aborted) {
          results(rows);
          hint(rows.length ? "" : "No more matches. Place a pin on the map.");
        }
      } catch {
        if (!controller.signal.aborted)
          hint("Street search unavailable. Use a map pin or a listed stop.");
      }
    }, 600);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, city, modal]);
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
    let draftPayment = "";
    if (book) {
      try {
        const stored = sessionStorage.getItem("booking");
        if (stored) {
          sessionStorage.removeItem("booking");
          const data = JSON.parse(stored);
          if (
            Date.now() < data.expires &&
            cityNames.includes(data.city) &&
            modes.includes(data.m) &&
            [data.a, data.b].every(
              (p) =>
                typeof p?.name === "string" &&
                Number.isFinite(p.lat) &&
                Number.isFinite(p.lng),
            )
          ) {
            changed.current = true;
            setCity(data.city);
            setA(data.a);
            setB(data.b);
            mode(data.m);
            draftPayment = data.payment;
          }
        }
      } catch {}
    }
    if (!contact)
      api("init")
        .then((v) => {
          setDemo(v.demo);
          setUser(v.user);
          setPayments(v.payments);
          setGoogle(v.google);
          setSupport(v.support);
          if (v.payments && draftPayment === "razorpay") setPayment("razorpay");
          if (!v.user && !book && !info && (!driver || v.demo)) show("Log in");
          if (book && !v.user && location.search.includes("signup"))
            show("Sign up");
          if (book && location.search.includes("google=failed") && v.user)
            error(
              "Could not link Google. Use the same verified email as your account.",
            );
          if (book && !v.user && location.search.includes("login"))
            show("Log in");
          if (v.demo && v.user) ready(true);
          if (page === "rides" && v.user) api("history").then(list).catch(fail);
        })
        .catch(fail);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (user && (book || page === "account")) loadProfile().catch(fail);
  }, [user]);
  useEffect(() => {
    if (!modal) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") show("");
    };
    const article = document.querySelector("article");
    if (article) article.scrollTop = 0;
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [modal]);
  function chooseCity(c: City) {
    changed.current = true;
    setCity(c);
    setA(places(c)[0]);
    setB(places(c)[1]);
    show("");
    error("");
    search("");
  }
  function usePickup(p: Point) {
    const nearest = cityNames.reduce((best, c) =>
      distance(p, places(c)[0]) < distance(p, places(best)[0]) ? c : best,
    );
    if (distance(p, places(nearest)[0]) >= 50000) {
      setLocError("Outside our service area. Choose a Maharashtra city.");
      return;
    }
    setCity(nearest);
    setA({ ...p, name: "Current location" });
    const stops = places(nearest);
    setB(
      nearest === city && distance(p, b) > 250
        ? b
        : distance(p, stops[1]) > 250
          ? stops[1]
          : stops[0],
    );
    show("");
    setLocError("");
  }
  useEffect(() => {
    if (!(book || page === "trip")) return;
    if (!navigator.geolocation) {
      setLocError("Location unavailable. Select a pickup.");
      return;
    }
    const watcher = navigator.geolocation.watchPosition(
      (fix) => {
        const p = { lat: fix.coords.latitude, lng: fix.coords.longitude };
        setPosition(p);
        setLocError("");
        if (book && !changed.current) {
          changed.current = true;
          usePickup(p);
        }
      },
      () => {
        setPosition(undefined);
        setLocError("Allow location access or select a pickup.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
    );
    return () => navigator.geolocation.clearWatch(watcher);
  }, [tracking]);
  function locate() {
    if (position && book) {
      changed.current = true;
      usePickup(position);
    } else {
      changed.current = false;
      setTracking((n) => n + 1);
    }
  }
  useEffect(() => {
    if (!book || demo === undefined) return;
    let stale = false;
    quote(undefined);
    const googleError = new URLSearchParams(location.search).get("google");
    error(
      googleError && user
        ? "Could not link Google. Use the same verified email as your account."
        : googleError === "password"
          ? "Log in with your password first, then connect Google from My account."
          : googleError
            ? "Google sign-in did not finish. Please try again."
            : "",
    );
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
  }, [demo, a, b, refresh, user]);
  useEffect(() => {
    if (!id || (!contact && !user)) return;
    let reconnect = false;
    const stream = new EventSource(
      "/api?" + (contact ? "token=" : "id=") + encodeURIComponent(id),
    );
    stream.onmessage = (e) => {
      const v = JSON.parse(e.data);
      reconnect = !!v.reconnect;
      if (reconnect) return;
      setOffline(false);
      if (v.error) {
        error(v.error);
        ride(null);
        stream.close();
        return;
      }
      ride(v);
      if (ended.includes(v.state)) stream.close();
    };
    stream.onerror = () => {
      if (!reconnect) setOffline(true);
      reconnect = false;
    };
    return () => stream.close();
  }, [id, user]);
  // Rider actions can finish before the next SSE snapshot.
  useEffect(() => {
    if (!r || page !== "trip") return;
    try {
      if (!ended.includes(r.state)) localStorage.setItem("receipt", receipt(r));
      else if (localStorage.getItem("receipt")?.startsWith("Trip " + r.id))
        localStorage.removeItem("receipt");
    } catch {
      error("Offline receipt storage unavailable");
    }
  }, [r, page]);
  useEffect(() => {
    if (driver && !demo && online && !r)
      api("driverStats").then(setStats).catch(fail);
  }, [driver, demo, online, !!r]);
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
        if (stop) return;
        if (p && v?.driver && v.state !== "SEARCHING")
          await api("ping", { id: v.id, driver: v.driver.id, point: p }).catch(
            () => {},
          );
        if (stop) return;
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
    changed.current = true;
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
    <a href="/rides" className={page === "rides" ? "selected" : ""}>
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
                <button
                  className="city"
                  aria-label="Choose city"
                  onClick={() => show("Choose city")}
                >
                  <MapPin size={17} />
                  <span>{city}</span>
                  <ChevronDown size={15} />
                </button>
              )}
              {user ? (
                <button
                  className="initial"
                  aria-label="Account"
                  onClick={() => show("Menu")}
                >
                  {user.name.charAt(0).toUpperCase()}
                </button>
              ) : (
                <div className="authlinks">
                  <button onClick={() => show("Log in")}>Log in</button>
                  <button onClick={() => show("Sign up")}>Sign up</button>
                </div>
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
      <main
        className={
          print
            ? "print"
            : info || page === "account" || page === "rides" || (driver && !r)
              ? "directory"
              : ""
        }
      >
        {!print &&
          !info &&
          page !== "account" &&
          page !== "rides" &&
          (book || r) && (
            <Street
              a={pickup}
              person={active || book ? position : undefined}
              locate={book ? locate : undefined}
              vehicle={r?.mode || m}
              b={drop}
              driver={r?.state === "SEARCHING" && !driver ? null : r?.driver}
              preview={book}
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
          {err && demo === undefined && !contact && (
            <button className="item" onClick={() => location.reload()}>
              Retry connection
            </button>
          )}
          {info && <Information page={page} />}
          {page === "account" && user && (
            <Profile
              user={user}
              saved={saved}
              google={google}
              use={chooseSaved}
              forget={(label) =>
                run(async () => {
                  await api("forgetPlace", { label });
                  await loadProfile();
                })
              }
            />
          )}
          {!user &&
            demo !== undefined &&
            !modal &&
            !book &&
            !info &&
            !contact &&
            (!driver || demo) && (
              <button className="primary" onClick={() => show("Log in")}>
                Log in to continue
              </button>
            )}
          {book && (
            <>
              {activeId && (
                <a className="item resume" href={"/trip/" + activeId}>
                  Resume your ride <ArrowRight size={18} />
                </a>
              )}
              <h1>
                Where to<span>?</span>
              </h1>
              <button className="locationLine" onClick={locate}>
                <LocateFixed size={15} />
                {locError ||
                  (position ? "Use my GPS location" : "Use current location")}
              </button>
              <div className="fields">
                {[a, b].map((v, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      changed.current = true;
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
                    changed.current = true;
                    setA(b);
                    setB(a);
                  }}
                >
                  <ArrowUpDown size={18} />
                </button>
              </div>
              <div className="sub">
                <h2>Choose a ride</h2>
                {q && routeInfo(q)}
              </div>
              <div className="fleet">
                {modes.map((type, i) => (
                  <button
                    key={type}
                    aria-pressed={type === m}
                    className={"choice " + (type === m ? "chosen" : "")}
                    onClick={() => mode(type)}
                  >
                    <img
                      src={
                        i < 2 ? "/cab.svg" : "/" + type.toLowerCase() + ".svg"
                      }
                      alt=""
                      className={i === 1 ? "silver" : ""}
                    />
                    <div>
                      <strong>{label(type)}</strong>
                      <small>
                        {
                          [
                            "AC · 4 seats",
                            "Fan · 4 seats",
                            "3 seats",
                            "1 seat",
                          ][i]
                        }
                      </small>
                    </div>
                    <b>{q ? money(q[type].total) : "…"}</b>
                    <em />
                  </button>
                ))}
              </div>
              <div className="paytabs">
                <button
                  aria-pressed={payment === "cash"}
                  onClick={() => setPayment("cash")}
                >
                  Cash
                </button>
                <button
                  aria-pressed={payment === "razorpay"}
                  onClick={() =>
                    payments
                      ? setPayment("razorpay")
                      : error("Online payment is unavailable. Choose cash.")
                  }
                >
                  UPI / Card {payments === "test" ? "· Test" : ""}
                </button>
              </div>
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
              {activeId ? (
                <a className="primary" href={"/trip/" + activeId}>
                  View current ride <ArrowRight />
                </a>
              ) : q && ttl ? (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (!user) {
                        show("Log in");
                        return;
                      }
                      const data = await api("book", {
                        id: q.id,
                        mode: m,
                        payment,
                      });
                      location.assign("/trip/" + data.id);
                    })
                  }
                >
                  {user ? "Book " + label(m) : "Log in to book"} ·{" "}
                  {money(q[m].total)} <ArrowRight />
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
              {!history.length && <p>No rides on this account yet.</p>}
              {history.map((v) => (
                <a className="item" href={"/trip/" + v.id} key={v.id}>
                  <img
                    width="58"
                    alt=""
                    src={
                      v.mode === "BIKE"
                        ? "/bike.svg"
                        : v.mode === "AUTO"
                          ? "/auto.svg"
                          : "/cab.svg"
                    }
                  />
                  <div className="pastTrip">
                    <strong>
                      {v.origin} → {v.destination}
                    </strong>
                    <small>{time(Date.parse(v.created))}</small>
                    <small>
                      {label(v.mode)} · {titles[v.state]}{" "}
                      {v.paid ? "· Paid" : ""}
                    </small>
                  </div>
                  <b>
                    {money(v.state.startsWith("CANCELLED") ? v.fee : v.total)}
                  </b>
                  <ChevronRight size={16} />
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
                      onClick={() =>
                        run(async () => {
                          ready(false);
                          await api("offline");
                          ride(null);
                          setKey("");
                        })
                      }
                    >
                      Stop sharing location
                    </button>
                  ) : (
                    <>
                      {user?.driver ? (
                        <p>Driver account linked · {user.email}</p>
                      ) : (
                        <>
                          <p>
                            Enter the key issued when your vehicle was approved.
                          </p>
                          <input
                            type="password"
                            value={key}
                            placeholder="Driver access key"
                            onChange={(e) => setKey(e.target.value)}
                          />
                          {user?.google ? (
                            <button
                              className="item"
                              disabled={!key}
                              onClick={() =>
                                run(async () => {
                                  await api("linkDriver", { key });
                                  setUser({ ...user, driver: true });
                                  setKey("");
                                })
                              }
                            >
                              Link this driver key to {user.email}
                            </button>
                          ) : (
                            google &&
                            (!user ? (
                              <button className="item" onClick={googleLogin}>
                                Continue with Google
                              </button>
                            ) : (
                              <a className="item" href="/account">
                                Connect Google to link your driver key
                              </a>
                            ))
                          )}
                        </>
                      )}
                      <button
                        className="primary"
                        onClick={() =>
                          run(async () => {
                            const point = await gps();
                            if (!user?.driver)
                              await api("driverLogin", { key });
                            ride(await api("inbox", { point }));
                            setKey("");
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
              {online && !r && (
                <>
                  <p className="searching">Waiting for a ride…</p>
                  {stats && (
                    <section className="check">
                      <h2>{stats.name}</h2>
                      <p>
                        {stats.vehicle} · {stats.city}
                      </p>
                      <strong>
                        {stats.rides} completed · {money(stats.fares)} in fares
                      </strong>
                      <small>
                        {stats.rating
                          ? stats.rating + " / 5 average rating"
                          : "No ratings yet"}{" "}
                        · Gross fares before settlement
                      </small>
                    </section>
                  )}
                </>
              )}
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
              {r.driver && (r.state !== "SEARCHING" || driver) && (
                <div className="person">
                  <img
                    src={
                      r.mode === "AUTO"
                        ? "/auto.svg"
                        : r.mode === "BIKE"
                          ? "/bike.svg"
                          : "/cab.svg"
                    }
                    width="82"
                    alt=""
                  />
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
                  {r.state !== "SEARCHING" && (
                    <a
                      className="item"
                      href={
                        "https://www.google.com/maps/dir/?api=1&destination=" +
                        encodeURIComponent(
                          coords(r.state === "IN_TRIP" ? drop : pickup),
                        )
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Navigation size={17} />
                      Navigate to{" "}
                      {r.state === "IN_TRIP" ? "drop-off" : "pickup"}
                    </a>
                  )}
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
                      <div className="check">
                        <small>Show the rider this code</small>
                        <b className="otp">{r.otp}</b>
                        <p>Waiting for the rider to start the trip.</p>
                      </div>
                    </>
                  )}
                  {["ACCEPTED", "MOVING_TO_PICKUP", "ARRIVED"].includes(
                    r.state,
                  ) && (
                    <button
                      className="item"
                      onClick={() => show("Release ride")}
                    >
                      Can’t reach pickup?
                    </button>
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
                  {r.state === "SEARCHING" && (
                    <>
                      <p className="searching">
                        Looking for a nearby {label(r.mode)} · {r.searchSeconds}
                        s left
                      </p>
                      {demo && r.driver && (
                        <button
                          className="primary"
                          onClick={() => action("simulate")}
                        >
                          Use automatic demo driver <ArrowRight />
                        </button>
                      )}
                    </>
                  )}
                  {r.driver &&
                    ["ACCEPTED", "MOVING_TO_PICKUP"].includes(r.state) && (
                      <p className="meta">
                        <Navigation size={16} />
                        {Math.round(distance(r.driver, pickup) / 10) * 10} m
                        from pickup · straight-line distance
                      </p>
                    )}
                  {r.simulated && active && (
                    <p className="paymentNote">
                      Demo ride ·{" "}
                      {r.state === "ARRIVED"
                        ? "Enter code " + r.otp + " below to start."
                        : r.state === "IN_TRIP"
                          ? "Your simulated ride takes about 30 seconds."
                          : "Your simulated driver is on the way."}
                    </p>
                  )}
                  {r.state === "ARRIVED" && (
                    <form
                      className="check"
                      onSubmit={(e) => {
                        e.preventDefault();
                        action("verify", { otp: code });
                      }}
                    >
                      <h2>Enter ride code</h2>
                      <p>
                        Check the number plate, then ask your driver for the
                        four-digit code. Only start once you are seated.
                      </p>
                      <input
                        aria-label="Ride code"
                        placeholder="Ride code"
                        className="otp"
                        pattern="[0-9]{4}"
                        required
                        inputMode="numeric"
                        maxLength={4}
                        value={code}
                        onChange={(e) => otp(e.target.value.replace(/\D/g, ""))}
                      />
                      <button className="primary" disabled={code.length !== 4}>
                        Start ride <ArrowRight />
                      </button>
                    </form>
                  )}
                  {!active && (
                    <Checkout
                      r={r}
                      api={api}
                      test={payments === "test"}
                      refresh={async () => ride(await api("read", { id }))}
                    />
                  )}
                  {active && (
                    <p className="paymentNote">
                      {r.payment === "cash" ? "Cash" : "Razorpay · UPI / Card"}{" "}
                      · Pay after the ride
                    </p>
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
                            Free rematch in {r.remaining}s if the driver makes
                            no progress.
                          </p>
                        )
                      )}
                      {demo && !r.simulated && (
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
                          onClick={() => show("Cancel ride?")}
                        >
                          Cancel ride ·{" "}
                          {r.free || r.state === "SEARCHING" ? "Free" : "₹25"}
                        </button>
                      )}
                    </>
                  )}
                  {r.state === "COMPLETED" && (
                    <Rating
                      rating={r.rating}
                      rate={(rating) => action("rate", { rating })}
                    />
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
                    <>
                      <button
                        className="primary"
                        onClick={() => {
                          draft(r.quote.city, pickup, drop, r.mode);
                          location.assign("/");
                        }}
                      >
                        Book this route again <ArrowRight />
                      </button>
                      <a className="item" href="/">
                        Book another ride
                      </a>
                    </>
                  )}
                </>
              )}
              {details && (
                <>
                  <h2>
                    {label(r.mode)} ·{" "}
                    {r.state.startsWith("CANCELLED")
                      ? "Quoted fare"
                      : r.payment === "razorpay"
                        ? r.paid
                          ? "Paid via Razorpay"
                          : "Online fare"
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
            <aside key={modal}>
              <div className="modalError">{err}</div>
              <div className="sub">
                <h2>{modal}</h2>
                <button aria-label="Close" onClick={() => show("")}>
                  <X />
                </button>
              </div>
              {modal === "Cancel ride?" && r && (
                <>
                  {active && r.state !== "IN_TRIP" ? (
                    <>
                      <p>
                        {r.free || r.state === "SEARCHING"
                          ? "There is no fee for cancelling now."
                          : "Cancelling now costs ₹25."}
                      </p>
                      <button className="primary" onClick={() => show("")}>
                        Keep my ride
                      </button>
                      <button
                        className="item urgent"
                        onClick={() =>
                          action("cancel", {
                            fee: r.free || r.state === "SEARCHING" ? 0 : 25,
                          })
                        }
                      >
                        Confirm cancellation ·{" "}
                        {r.free || r.state === "SEARCHING" ? "Free" : "₹25"}
                      </button>
                    </>
                  ) : (
                    <p>
                      The trip status changed. Cancellation is no longer
                      available.
                    </p>
                  )}
                </>
              )}
              {modal === "Release ride" && (
                <>
                  <p>
                    We’ll look for another driver at no charge to the rider.
                  </p>
                  <button className="primary" onClick={() => action("release")}>
                    Release ride
                  </button>
                </>
              )}
              {modal === "Choose city" && (
                <CityPicker city={city} choose={chooseCity} />
              )}
              {["Log in", "Sign up"].includes(modal) && (
                <Account
                  key={modal}
                  signup={modal === "Sign up"}
                  google={google ? googleLogin : undefined}
                  change={() => {
                    error("");
                    show(modal === "Sign up" ? "Log in" : "Sign up");
                  }}
                  submit={(data) =>
                    run(async () => {
                      const v = await api(
                        modal === "Sign up" ? "signup" : "login",
                        data,
                      );
                      setUser(v);
                      show("");
                      quote(undefined);
                      if (!book) location.reload();
                      else window.history.replaceState(null, "", "/");
                    })
                  }
                />
              )}
              {editing && (
                <>
                  <input
                    autoFocus
                    placeholder={"Search " + city + " addresses"}
                    maxLength={90}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <button
                    className="item"
                    onClick={() =>
                      run(async () =>
                        modal === "Pickup"
                          ? usePickup(await gps())
                          : pick({
                              ...(await gps()),
                              name: "Current location",
                            }),
                      )
                    }
                  >
                    <LocateFixed size={18} />
                    Use current location
                  </button>
                  {user && !query && (
                    <>
                      {saved.map((p) => (
                        <button
                          key={p.label}
                          className="item"
                          onClick={() => chooseSaved(p)}
                        >
                          <MapPin size={16} />
                          {p.label} · {p.place.name}
                        </button>
                      ))}
                      <small>
                        Save {modal === "Pickup" ? a.name : b.name} as
                      </small>
                      <div className="popular">
                        {["Home", "Work"].map((label) => (
                          <button
                            key={label}
                            onClick={() =>
                              run(async () => {
                                await api("savePlace", {
                                  city,
                                  label,
                                  place: modal === "Pickup" ? a : b,
                                });
                                await loadProfile();
                              })
                            }
                          >
                            {saved.some((v) => v.label === label)
                              ? "Replace "
                              : ""}
                            {label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {nearby.map((p) => (
                    <button
                      key={p.name}
                      className="item"
                      onClick={() => pick(p)}
                    >
                      <MapPin size={17} />
                      {p.name}
                    </button>
                  ))}
                  {lookup && <small>{lookup}</small>}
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
                    Tap the street map to place a pin. Address search by Photon
                    and OpenStreetMap.
                  </p>
                </>
              )}
              {modal === "Menu" && (
                <>
                  <div className="menu">
                    {user ? (
                      <>
                        <h2>{user.name}</h2>
                        <p>{user.email}</p>
                        <a href="/account">My account &amp; saved places</a>
                        <button
                          className="item"
                          onClick={() =>
                            run(async () => {
                              await api("logout");
                              localStorage.removeItem("receipt");
                              location.replace("/");
                            })
                          }
                        >
                          Log out
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="item" onClick={() => show("Log in")}>
                          Log in
                        </button>
                        <button
                          className="item"
                          onClick={() => show("Sign up")}
                        >
                          Sign up
                        </button>
                      </>
                    )}
                    {ridesLink}
                    {driverLink}
                    <a href="/">Book a ride</a>
                    <a href="/safety">Safety</a>
                    <a href="/help">Help and support</a>
                    <a href="/about">About LocalCab</a>
                  </div>
                  <p>
                    {demo ? "Local demo · Test drivers only" : "Live dispatch"}{" "}
                    · {payments ? "Cash and Razorpay" : "Cash payments"}
                  </p>
                </>
              )}
              {modal === "Fare details" && q && (
                <>
                  <Breakdown q={q} m={m} />
                  <p>
                    {payment === "cash" ? "Cash" : "Online"} payment.
                    Cancellation after acceptance costs ₹25. If your driver
                    stalls for over 150 seconds before arrival, you can rematch
                    for free.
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
                    : support
                      ? "Delivery to operations is queued."
                      : "No live support channel is connected."}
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
            </aside>
          )}
        </article>
      </main>
    </>
  );
}
