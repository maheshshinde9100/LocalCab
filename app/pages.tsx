import {
  ArrowRight,
  LifeBuoy,
  MapPin,
  ShieldCheck,
  Star,
  Code2,
  Mail,
  History,
  BadgeCheck,
  Trash2,
} from "lucide-react";
import type { User } from "./controls";
import type { City, Place } from "@/lib/model";
export type Saved = { label: string; place: Place; city: City };
export function Profile({
  user,
  saved,
  google,
  forget,
  use,
}: {
  user: User;
  saved: Saved[];
  google: boolean;
  forget: (label: string) => void;
  use: (p: Saved) => void;
}) {
  return (
    <>
      <div className="profileBadge">{user.name.charAt(0).toUpperCase()}</div>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
      {user.google ? (
        <p className="meta">
          <BadgeCheck size={18} /> Google connected
        </p>
      ) : (
        google && (
          <a className="item" href="/api/auth/google?link=1&next=/account">
            Connect Google with this email <ArrowRight size={17} />
          </a>
        )
      )}
      <h2>Saved places</h2>
      {!saved.length && (
        <p>
          Choose a pickup or drop-off on the booking screen and save it as Home
          or Work.
        </p>
      )}
      {saved.map((p) => (
        <div className="saved" key={p.label}>
          <button className="item" onClick={() => use(p)}>
            <MapPin size={18} />
            <span>
              {p.label}
              <small>
                {p.place.name} · {p.city}
              </small>
            </span>
          </button>
          <button
            aria-label={"Remove " + p.label}
            onClick={() => forget(p.label)}
          >
            <Trash2 size={18} />
          </button>
        </div>
      ))}
      <a className="item" href="/rides">
        <History size={18} />
        My rides and receipts
      </a>
      <a className="item" href="/safety">
        <ShieldCheck size={18} />
        Safety
      </a>
      <a className="item" href="/help">
        <LifeBuoy size={18} />
        Help and support
      </a>
      <a className="primary" href="/">
        Book a ride <ArrowRight />
      </a>
    </>
  );
}
export function Information({ page }: { page: string }) {
  return (
    <>
      {page === "about" ? (
        <>
          <h1>
            About LocalCab<span>.</span>
          </h1>
          <p>
            Compare bike, auto and cab fares across Maharashtra. Choose a
            pickup, check the fare and follow your ride from the same screen.
          </p>
          <h2>Developer</h2>
          <p>Mahesh Shinde</p>
          <a className="item" href="https://github.com/maheshshinde9100">
            <Code2 size={18} />
            maheshshinde9100
          </a>
          <a className="item" href="mailto:maheshshinde9100@gmail.com">
            <Mail size={18} />
            maheshshinde9100@gmail.com
          </a>
        </>
      ) : page === "safety" ? (
        <>
          <h1>
            Ride safety<span>.</span>
          </h1>
          <h2>Before pickup</h2>
          <p>
            Match the vehicle and registration with your ride details. Enter the
            driver’s code only when seated.
          </p>
          <h2>Share your trip</h2>
          <p>
            Open Safety &amp; sharing during a ride. Anyone with the link can
            see the route and driver position for up to two hours or until the
            ride ends.
          </p>
          <h2>Get help</h2>
          <p>
            Use Escalate to support to record a ticket. For an emergency,
            contact local emergency services directly. A support ticket does not
            call emergency services.
          </p>
        </>
      ) : (
        <>
          <h1>
            Help &amp; support<span>.</span>
          </h1>
          <details open>
            <summary>How do I find a booking?</summary>
            <p>
              Open My rides and select your trip. You can track an active ride,
              reopen checkout or print the fare and incident summary.
            </p>
          </details>
          <details>
            <summary>Can I cancel for free?</summary>
            <p>
              Cancel free while searching or after 150 seconds without driver
              progress before arrival. Other cancellations before the ride
              starts cost ₹25.
            </p>
          </details>
          <details>
            <summary>What if the AC is off?</summary>
            <p>
              During the first three minutes of an AC ride, select No on the AC
              check to apply the non-AC fare.
            </p>
          </details>
          <details>
            <summary>How do I report an extra charge?</summary>
            <p>
              Select Driver asked for extra during the ride. Use the support
              button to open a ticket and My rides to find your report.
            </p>
          </details>
          <a className="item" href="/rides">
            My rides <ArrowRight size={17} />
          </a>
        </>
      )}
      <a href="/safety" className="item">
        <ShieldCheck size={18} />
        Safety
      </a>
      <a href="/about" className="item">
        About LocalCab
      </a>
      <a href="/" className="primary">
        Book a ride <ArrowRight />
      </a>
    </>
  );
}
export function Rating({
  rating,
  rate,
}: {
  rating: number | null;
  rate: (value: number) => void;
}) {
  return (
    <div className="rating">
      <h2>{rating ? "Your rating" : "How was your ride?"}</h2>
      <div>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            disabled={!!rating}
            aria-label={n + " stars"}
            onClick={() => rate(n)}
          >
            <Star fill={rating && rating >= n ? "#ffaf32" : "none"} />
          </button>
        ))}
      </div>
    </div>
  );
}
