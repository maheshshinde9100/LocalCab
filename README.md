<div align="center">

# LocalCab

**Bike, auto and cab booking across Maharashtra**

Developed by [Mahesh Shinde](https://github.com/maheshshinde9100) · [maheshshinde9100@gmail.com](mailto:maheshshinde9100@gmail.com)

Next.js App Router · TypeScript · PostgreSQL · MapLibre · Three.js

[Product tour](#product-tour) · [Razorpay checkout](#razorpay-checkout) · [Architecture](#architecture) · [Trip lifecycle](#trip-lifecycle) · [Local setup](#local-setup) · [Deployment](#deployment)

</div>

![Desktop booking screen showing the Pune Railway Station to Koregaon Park route, four vehicle prices and the five-minute fare lock](docs/screenshots/desktop.png)

## Service areas

Choose from 51 Maharashtra locations, including Mumbai, Pune, Nagpur, Nashik, Thane, Navi Mumbai, Pimpri-Chinchwad, Chhatrapati Sambhajinagar, Kolhapur and Solapur. The [city directory](lib/model.ts) supplies local reference points. Listed cities have demo vehicles. Real availability depends on online drivers and local service approvals.

<details>
<summary>All 51 supported locations</summary>

Ahilyanagar, Akola, Alibag, Amravati, Badlapur, Baramati, Beed, Bhandara, Bhiwandi, Bhusawal, Buldhana, Chandrapur, Chhatrapati Sambhajinagar, Dharashiv, Dhule, Gadchiroli, Gondia, Hingoli, Ichalkaranji, Jalgaon, Jalna, Kalyan-Dombivli, Karad, Kolhapur, Latur, Lonavala, Malegaon, Mira-Bhayandar, Mumbai, Nagpur, Nanded, Nandurbar, Nashik, Navi Mumbai, Oros, Palghar, Panvel, Parbhani, Pimpri-Chinchwad, Pune, Ratnagiri, Sangli, Satara, Shirdi, Solapur, Thane, Ulhasnagar, Vasai-Virar, Wardha, Washim, Yavatmal.

</details>

The person on the map represents your device location when permission is granted. Confirm the pickup before booking. A saved stop or map pin works without GPS. The app sends location searches to Photon and route coordinates to OSRM.

## Why I built LocalCab

I wanted to solve a problem I noticed in everyday ride booking. Once a driver accepts a request, the rider has very little control over what happens next. If the cab stops moving, the rider has to decide whether to wait or risk a cancellation charge. If the price changes at pickup, the rider may have to argue about what the app originally showed.

LocalCab keeps the original quote, the driver's progress and the decisions made during the trip together. That gives riders a way to act while the problem is happening and a record they can use afterward.

| Problem I found | What LocalCab does |
| --- | --- |
| The driver accepts but makes no progress toward pickup. | After more than 150 seconds without a meaningful distance drop, the rider can cancel the assignment for free and immediately request another driver. |
| The final price is difficult to check against the booking screen. | The server stores both itemized cabin prices for five minutes. Booking uses the stored quote. Optional tipping appears only after completion. |
| The driver asks for extra cash or switches to a meter after OTP verification. | The active receipt stays readable offline. A one-tap report records the quote, driver, vehicle, server time and available GPS location for a printable dispute summary. |
| The rider pays for AC but the vehicle has no working AC. | The rider can report it within three minutes of starting the ride. The server applies the original Non-AC price and flags the vehicle for review. |
| A trusted contact or support agent needs the trip details quickly. | A read-only tracking link expires after two hours or when the trip ends. Escalation creates a high-priority ticket with up to 20 recent GPS points. |

## Product tour

The screens below follow a demo ride from **Pune Railway Station to Koregaon Park**. Open any screenshot to inspect the full-size image.

<table>
  <thead>
    <tr><th width="33%">Choose a ride</th><th width="34%">Check AC at pickup</th><th width="33%">Share or escalate</th></tr>
  </thead>
  <tbody>
    <tr valign="top">
      <td><a href="docs/screenshots/mobile.png"><img src="docs/screenshots/mobile.png" alt="Mobile booking with AC and Non-AC prices" width="100%"></a></td>
      <td><a href="docs/screenshots/ac-check.png"><img src="docs/screenshots/ac-check.png" alt="AC confirmation and the option to reduce the fare to 99 rupees" width="100%"></a></td>
      <td><a href="docs/screenshots/safety.png"><img src="docs/screenshots/safety.png" alt="Safety drawer with a tracking link and support escalation" width="100%"></a></td>
    </tr>
  </tbody>
</table>

<details>
<summary>Rider registration and login in Nagpur</summary>

![Sign up from the Nagpur route screen](docs/screenshots/signup.png)

![Log in to an existing rider account](docs/screenshots/login.png)

</details>

### How the fare changes

For the 3.7 km example above, the rider books AC for ₹124. If the AC is off and the rider reports it during the pickup check, the fare drops to ₹99. Both prices came from the same quote, so the app can apply the ₹25 reduction without requesting a new route.

| Fare component | AC | Non-AC |
| :--- | ---: | ---: |
| Base | ₹55 | ₹42 |
| Distance | ₹63 at ₹17/km | ₹52 at ₹14/km |
| Estimated waiting | ₹0 | ₹0 |
| Tax at 5% | ₹6 | ₹5 |
| **Total** | **₹124** | **₹99** |

These are sample rates from [the fare model](lib/model.ts). The app rounds distance charges and tax to whole rupees. Riders choose cash or Razorpay before booking. Optional post-trip tips remain cash only.

### Accounts and online payments

When configured, use **Continue with Google** on either account form. You can also sign up with a name, email and password. Rider accounts use salted scrypt password hashes, login attempt limits and revocable 30-day sessions. The arrival code is separate from account authentication. Once the driver marks arrival, the assigned driver sees a four-digit code. Only the signed-in rider who booked the trip can submit it.

Razorpay checkout opens after completion or a paid cancellation. The server creates an INR order from the final stored fare or fee, reuses the order on retries, verifies the checkout signature and fetches the payment to confirm the order, currency, amount and captured status. Reopening checkout reconciles a previously captured payment. The demo accepts only test keys. Never commit keys or use live credentials in a demo.

## Razorpay checkout

This walkthrough follows a **₹145 auto ride in Nashik**. The browser test used Razorpay test mode and a dummy mobile number. No money moved.

![Razorpay checkout requesting contact details for a completed Nashik ride](docs/screenshots/razorpay-checkout.png)

| Choose a payment method | Simulate the bank response |
| :--- | :--- |
| [![Razorpay Netbanking options with Canara Bank](docs/screenshots/razorpay-options.png)](docs/screenshots/razorpay-options.png) | [![Razorpay demo bank with Success and Failure controls](docs/screenshots/razorpay-bank.png)](docs/screenshots/razorpay-bank.png) |
| The rider selects **Netbanking** and chooses Canara Bank. | The test selects **Success** to exercise the payment callback. |

The [checkout test](tests/checkout.mjs) passed when LocalCab displayed **Payment confirmed**. The [payment service](lib/payments.ts) checks the signature and verifies that Razorpay captured exactly 14,500 paise against the stored order.

## Architecture

One Next.js application serves the rider, driver and trusted contact. The server owns fares, trip transitions, access checks and dispatch decisions. PostgreSQL transactions keep changes to the trip and its related records together.

```mermaid
flowchart TB
    subgraph Clients["Browser clients"]
        R["Rider"]
        D["Driver"]
        C["Trusted contact"]
    end
    subgraph App["Next.js App Router"]
        API["Route handler · /api"]
        S["Ride service"]
        W["Alert delivery worker"]
    end
    R -->|"Bookings and reports"| API
    D -->|"Offers, GPS and arrival"| API
    C -->|"Read-only token"| API
    API -->|"Server-sent events"| R
    API -->|"Public trip updates"| C
    API --> S
    API -->|"Orders and payment verification"| Pay["Razorpay"]
    API -->|"Accounts and sessions"| DB
    S -->|"Driving route"| OSRM["OSRM"]
    S <-->|"Transactions"| DB[("PostgreSQL")]
    DB -->|"Pending tickets"| W
    W -->|"JSON webhook"| Ops["Operations"]
    R -->|"Local receipt"| Cache["Browser storage and service worker"]
```

| Layer | Responsibility | Implementation |
| --- | --- | --- |
| Rider and driver interface | Booking, active ride, history, driver controls and printable evidence | [app/cab.tsx](app/cab.tsx) |
| Map | Street tiles, route line, GPS trail, animated vehicle and fallback diagram | [app/map.tsx](app/map.tsx), [app/car.ts](app/car.ts) |
| HTTP and live updates | Same-origin actions, session cookies and scoped event streams | [app/api/route.ts](app/api/route.ts) |
| Ride service | Quote validation, dispatch, OTP checks, incidents, sharing and tickets | [lib/service.ts](lib/service.ts) |
| Persistence | PostgreSQL pool or embedded PGlite, constraints and transactions | [lib/db.ts](lib/db.ts), [lib/schema.ts](lib/schema.ts) |
| Offline access | Cached fallback page and last active receipt | [public/sw.js](public/sw.js), [public/offline.html](public/offline.html) |
| Alert delivery | Initial delivery after the response and retries for pending tickets | [instrumentation.ts](instrumentation.ts) |

### Data relationships

```mermaid
erDiagram
    RIDERS ||--o| ACCOUNTS : registers
    ACCOUNTS ||--o{ SESSIONS : opens
    RIDERS ||--o{ QUOTES : requests
    RIDERS ||--o{ TRIPS : books
    QUOTES ||--o| TRIPS : prices
    DRIVERS o|--o{ TRIPS : serves
    TRIPS ||--o{ OFFERS : generates
    DRIVERS ||--o{ OFFERS : receives
    TRIPS ||--o{ EVENTS : records
    TRIPS ||--o{ GPS : collects
    TRIPS ||--o{ INCIDENTS : documents
    QUOTES ||--o{ INCIDENTS : substantiates
    TRIPS ||--o{ SHARES : authorizes
    TRIPS ||--o| TICKETS : escalates
```

A unique quote reference prevents reuse. Partial unique indexes prevent a rider or driver from having two active trips. Offers retain previous matches so dispatch can skip drivers already tried. A database trigger rejects updates, deletions and truncation of incident records. Database administrators retain control over the schema.

## Trip lifecycle

```mermaid
stateDiagram-v2
    [*] --> SEARCHING
    SEARCHING --> ACCEPTED : Driver accepts
    SEARCHING --> CANCELLED_FREE : Rider cancels
    ACCEPTED --> MOVING_TO_PICKUP : At least 100 m closer
    ACCEPTED --> ARRIVED : Already within 100 m
    MOVING_TO_PICKUP --> ARRIVED : Within 100 m
    ACCEPTED --> CANCELLED_FREE : Stalled
    MOVING_TO_PICKUP --> CANCELLED_FREE : Stalled
    CANCELLED_FREE --> SEARCHING : Rider chooses rematch
    CANCELLED_FREE --> [*] : Rider ends booking
    ACCEPTED --> CANCELLED_PAID : Cancel before stall
    MOVING_TO_PICKUP --> CANCELLED_PAID : Cancel before stall
    ARRIVED --> CANCELLED_PAID : Cancel after arrival
    CANCELLED_PAID --> [*]
    ARRIVED --> IN_TRIP : Rider enters valid code
    IN_TRIP --> COMPLETED : Driver finishes
    COMPLETED --> [*]
```

**Progress and rematching.** Acceptance starts the clock. The server compares each GPS ping with the last qualifying distance to the pickup. A cumulative improvement of at least 100 metres resets the clock. After more than 150 seconds without that improvement, the rider can choose a free rematch. The server records the cancelled assignment, rotates the OTP and searches for another eligible driver under the same trip and quote. The sample cancellation fee is ₹25 after acceptance when free cancellation is unavailable.

**Live tracking.** The driver screen publishes GPS while open. Rider and contact screens receive snapshots approximately every 1.8 seconds. The contact view omits the pickup OTP, prices and private incident details. Anyone with the link can follow the active ride until the link expires.

**Offline evidence.** The service worker caches a receipt page. The browser stores the latest active trip ID, driver, vehicle, route endpoints and fare locally. It adds the verified ride code and start time once the rider starts the trip. The app removes that receipt when it observes trip closure. Use a private device. Reporting and escalation require connectivity.

## Routes

| Path | Access | Purpose |
| --- | --- | --- |
| `/` | Rider | Select a city and pickup, then compare AC, Non-AC, Auto and Bike |
| `/login`, `/signup` | Public | Sign in or register a rider account |
| `/rides` | Rider session | Review trips, payment status and fares, rate completed trips and rebook |
| `/account` | Rider session | Manage Home and Work, connect Google to a password account |
| `/about`, `/safety`, `/help` | Public | Developer details, ride safety and booking help |
| `/api/auth/google`, `/api/auth/google/callback` | OAuth 2.0 | Start and finish Google sign-in |
| `/api/maintenance` | Cron bearer token | Prune expired sessions, links and old unused quotes and retry an alert |
| `/trip/[id]` | Booking owner | Track, rematch, verify AC, share, report and tip |
| `/driver` | Driver key or local demo | Respond to offers, share GPS, display the pickup code and complete rides |
| `/track/[token]` | Valid link | Follow an active ride without signing in |
| `/dispute/[id]` | Booking owner | Print the original quote and incident history |
| `/api` | Scoped by action | Submit JSON actions through POST or receive an event stream through GET |

## Local setup

Use **Node.js 24**, npm and a modern browser. The default demo uses embedded PostgreSQL with seeded drivers. It needs no external database credentials.

```sh
git clone https://github.com/maheshshinde9100/LocalCab.git
cd LocalCab
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Run only one server per embedded database. Local data persists in `.data/`.

### Try a complete ride

For a one-tab demo, sign up, select a vehicle, book and choose **Use automatic demo driver**. The simulated driver arrives in about nine seconds. Enter the code shown in the demo message, start the ride and wait about 30 seconds for completion. Return to an active trip from **Resume your ride**. The automatic driver advances when the rider screen reads the trip. Only demo mode offers simulation.

For a manual two-tab walkthrough, follow these steps.

1. Sign up or log in. Choose a city, pickup and destination. Select **AC Cab** and book while the quote is valid.
2. Select **Open demo driver** in the same browser. Accept the offer and leave the rider tab open.
3. Select **Simulate drive to pickup**, mark arrival and read the driver’s code. Enter that code on the rider screen and select **Start ride**.
4. Return to the rider screen. Report that AC is off to see the lower fare, then open **Safety & sharing**.
5. Open the tracking link in a private window. Report an extra cash request and inspect the printable summary.
6. Complete the ride from the driver tab. Pay using the method chosen at booking. Check that the link has expired and the rider can now record a cash tip.

To test a stall separately, accept an offer and leave the driver stationary for over 150 seconds before arrival. Choose **Cancel free & rematch** on the rider screen.

## Verification

| Command | What it checks |
| --- | --- |
| `npm test` | Disposable PostgreSQL, mock Google token and key endpoints, production driver policy, payment and webhook tests |
| `node tests/booking.mjs` | Mobile automatic ride, 3D markers, saved places, recovery, ratings and rebooking |
| `npm run check:vercel` | Local configuration format check without displaying values or calling providers |
| `npm run build` | Production compilation, TypeScript checks and page generation |
| `node tests/checkout.mjs` | Opens a test-mode Razorpay checkout for a completed Nashik auto ride. Set `TEST_BANK=1` to exercise the simulated bank success path |
| `node tests/browser.mjs` | Edge walkthrough covering rider, driver, anonymous tracking, offline receipt, safety, tipping and dispute printing |

Leave `DATABASE_URL` unset for tests. For the browser walkthrough, install Microsoft Edge and run `npm run dev -- -H localhost -p 3056` in a separate terminal. Use a fresh demo database because the test creates a demo account, completes a ride and flags a vehicle. Screenshots are written to `test-results/`.

## Deployment

### Vercel and Google OAuth 2.0

1. Use a dedicated PostgreSQL database with TLS and a connection pool. Use the pooled URI as `DATABASE_URL`. The first connection runs the schema under a PostgreSQL advisory lock. The database role needs permission to create and alter the application schema. Vercel requires a remote database and production rejects demo mode.
2. Set `APP_URL` to your HTTPS production origin, for example `https://rides.example.com`. Create a **Web application** client in [Google Cloud](https://console.cloud.google.com/auth/clients). Configure the consent screen and register the exact callback `https://rides.example.com/api/auth/google/callback` with your domain substituted. For local testing add `http://localhost:3000/api/auth/google/callback` and use `APP_URL=http://localhost:3000` in `.env.local` with development OAuth credentials.
3. Fill the ignored `.vercel.env` file. On a fresh clone copy `.vercel.env.example` and generate each missing app secret independently with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Keep the populated file private. Run `npm run check:vercel` to check for missing values.
4. Import the populated variables into the project's **Production** environment in Vercel and deploy with the Next.js preset and Node.js 24. The local file is excluded from uploads. Use a separate database and credentials for previews. Keep both Razorpay fields blank for cash-only bookings.
5. Sign in on the configured domain and test **My account**, logout, sign-in and ride recovery. A password account with a matching email must first log in with its password, then explicitly connect Google from **My account**. The server uses [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), authorization code with PKCE, a signed ten-minute flow cookie, state, nonce and signed ID token verification. Provider tokens are discarded. The app stores the stable subject ID and uses revocable LocalCab sessions.
6. Provision approved drivers using the command below with the production database configured. A driver can use their key for a 12-hour session, or sign in with a Google-linked account and explicitly link the key on `/driver`. Linking retires standalone key login for that vehicle. Drivers must allow GPS, stay online and be within 100 m of pickup and 200 m of drop-off to mark those stages. Dashboard totals are gross fares, not payout confirmations.

For a persistent Node host, disable proxy buffering for server-sent events. Vercel receives short streams that automatically reconnect. Configure environment variables in the deployment platform or an ignored root `.env` file.

| Variable | Configuration |
| --- | --- |
| `APP_URL` | Canonical HTTPS app origin without a path. The sign-in button only appears on this origin when configured. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Web client credentials issued by Google. |
| `OAUTH_SECRET` | Private signing secret for the Google flow cookie. |
| `CRON_SECRET` | Separate bearer secret for [Vercel Cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs). The daily maintenance job runs at 02:00 UTC. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Matched gateway credentials. Use test mode locally and automatic capture. The secret stays on the server. |
| `DATABASE_URL` | PostgreSQL connection string. Use TLS for a remote database. Omitting it enables the local embedded demo. |
| `OPS_WEBHOOK_URL` | HTTPS endpoint for high-priority alerts. Deduplicate by the `Idempotency-Key` header. Without an endpoint, tickets stay in the database. |
| `ROUTING_URL` | OSRM base URL without a trailing slash. The demo defaults to the public routing service. |
| `DEMO_MODE` | Leave unset with a production database. Enabling this allows simulated driver controls. |
| `LOCAL_DB` | Optional embedded database path. Use `memory://` for a disposable local run. |

```sh
npm run build
npm run driver -- "Driver Name" "MH 12 AB 1234" "Swift Dzire" Pune "AC,NON_AC"
npm start
```

The driver command reads the root `.env` file and prints the access key once. Store it privately. Use `AC`, `NON_AC`, `AUTO` or `BIKE` for a single service. Drivers open `/driver`, enter the key and allow location access.

### Operational limits

- Sign in again to recover account history. Password-only accounts do not have email verification or password recovery. Legacy MongoDB data is not imported.
- Online drivers poll their inbox and can match waiting riders. Search expires after three minutes on the next dispatch check. Keep the driver tab active for GPS. Street tiles come from OpenFreeMap. A diagram replaces unavailable tiles. Only demo mode permits estimated distances when routing fails.
- A failed AC check requires manual vehicle review before AC dispatch can resume. The sample fares and fees need local validation before commercial use.
- Support tickets retain up to 20 recent driver GPS points. New alerts trigger an immediate delivery attempt. Failed deliveries retry on a persistent server every 30 seconds. On Vercel the daily job retries one pending alert. Provide a monitored queue with faster retries before relying on urgent response. A ticket does not contact emergency services.
- Before a public launch, establish driver verification, account recovery, location retention rules, abuse controls, a staffed operations channel and suitable mapping service capacity.
