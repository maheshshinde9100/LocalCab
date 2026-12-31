"use client";
import { useState } from "react";
import {
  ArrowRight,
  LockKeyhole,
  Eye,
  EyeOff,
  MapPin,
  Search,
  UserRound,
  WalletCards,
  CheckCircle2,
} from "lucide-react";
import { cityNames, type City, type Ride, money } from "@/lib/model";
export type User = {
  name: string;
  email: string;
  google?: boolean;
  driver?: boolean;
};
export type Api = (op: string, args?: object) => Promise<any>;
export function Account({
  signup,
  google,
  change,
  submit,
}: {
  signup: boolean;
  google?: () => void;
  change: () => void;
  submit: (data: object) => void;
}) {
  const [visible, toggle] = useState(false);
  return (
    <form
      className="account"
      onSubmit={(e) => {
        e.preventDefault();
        submit(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      <div className="identity">
        <UserRound size={32} />
      </div>
      <h1>
        {signup ? "Join LocalCab" : "Welcome back"}
        <span>.</span>
      </h1>
      <p>
        {signup
          ? "Create a rider account to confirm bookings and keep your receipts."
          : "Log in to book or pick up where you left off."}
      </p>
      {google && (
        <>
          <button className="item google" type="button" onClick={google}>
            Continue with Google <ArrowRight size={17} />
          </button>
          <small className="divider">or use email</small>
        </>
      )}
      {signup && (
        <label>
          Full name
          <input
            required
            name="name"
            autoComplete="name"
            placeholder="Your name"
            minLength={2}
            maxLength={64}
          />
        </label>
      )}
      <label>
        Email address
        <input
          type="email"
          required
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          maxLength={254}
        />
      </label>
      <label>
        Password
        <div className="secret">
          <input
            name="password"
            type={visible ? "text" : "password"}
            required
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder="At least 10 characters"
            minLength={10}
            maxLength={128}
          />
          <button
            aria-label={visible ? "Hide password" : "Show password"}
            type="button"
            onClick={() => toggle(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </label>
      <button className="primary">
        {signup ? "Create account" : "Log in"}
        <ArrowRight />
      </button>
      <button className="link" type="button" onClick={change}>
        {signup ? "Already registered? Log in" : "New here? Sign up"}
      </button>
    </form>
  );
}
export function CityPicker({
  choose,
  city,
}: {
  choose: (c: City) => void;
  city: City;
}) {
  const [term, search] = useState("");
  const aliases: Partial<Record<City, string>> = {
    "Chhatrapati Sambhajinagar": "Aurangabad",
    Ahilyanagar: "Ahmednagar",
    Dharashiv: "Osmanabad",
    Oros: "Sindhudurg",
    Sangli: "Miraj Kupwad",
    "Pimpri-Chinchwad": "PCMC",
  };
  const matches = cityNames
    .filter((c) =>
      (c + " " + (aliases[c] || ""))
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    )
    .sort();
  return (
    <>
      <div className="finder">
        <Search size={18} />
        <input
          autoFocus
          placeholder="Find your city"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!term && (
        <>
          <small>Popular cities</small>
          <div className="popular">
            {(
              [
                "Pune",
                "Mumbai",
                "Thane",
                "Nashik",
                "Nagpur",
                "Navi Mumbai",
              ] as City[]
            ).map((c) => (
              <button key={c} onClick={() => choose(c)}>
                {c}
              </button>
            ))}
          </div>
        </>
      )}
      <small>Maharashtra · {matches.length} cities</small>
      {matches.map((c) => (
        <button className="cityRow" key={c} onClick={() => choose(c)}>
          <MapPin size={16} />
          {c}
          {city === c && <CheckCircle2 size={16} />}
        </button>
      ))}
    </>
  );
}
let checkoutScript: Promise<void> | undefined;
function loadCheckout() {
  return (checkoutScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => {
      checkoutScript = undefined;
      s.remove();
      reject(Error("Could not load Razorpay. Check your connection."));
    };
    document.head.append(s);
  }));
}
export function Checkout({
  r,
  api,
  refresh,
  test,
}: {
  r: Ride;
  api: Api;
  refresh: () => Promise<void>;
  test: boolean;
}) {
  const [busy, wait] = useState(false),
    [msg, status] = useState("");
  const amount = r.state === "COMPLETED" ? r.quote[r.mode].total : r.fee;
  async function pay() {
    wait(true);
    status("");
    try {
      const order = await api("checkout", { id: r.id });
      if (order.paid) {
        await refresh();
        wait(false);
        return;
      }
      await loadCheckout();
      const checkout = new (window as any).Razorpay({
        ...order,
        name: "LocalCab",
        description: r.quote.pickup.name + " to " + r.quote.dropoff.name,
        theme: { color: "#173f39" },
        modal: {
          ondismiss: () => {
            wait(false);
            status("Checkout closed. Reopen to check payment status.");
          },
        },
        handler: async (response: object) => {
          try {
            await api("confirmPayment", { ...response, id: r.id });
            await refresh();
          } catch (e) {
            status((e as Error).message);
          } finally {
            wait(false);
          }
        },
      });
      checkout.on("payment.failed", () => {
        status(
          "Payment unsuccessful. Retry or check the transaction in Razorpay.",
        );
        wait(false);
      });
      checkout.open();
    } catch (e) {
      status((e as Error).message);
      wait(false);
    }
  }
  if (!amount) return null;
  if (r.payment === "cash")
    return <p>Pay {money(amount)} directly to your driver in cash.</p>;
  return (
    <section className="settle">
      <small>Razorpay {test ? "· Test mode · No real payment" : ""}</small>
      {r.paid ? (
        <strong>Payment confirmed · {money(amount)}</strong>
      ) : (
        <button disabled={busy} className="primary" onClick={pay}>
          <WalletCards />
          {busy ? "Checking…" : "Pay " + money(amount)}
          <ArrowRight />
        </button>
      )}
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
