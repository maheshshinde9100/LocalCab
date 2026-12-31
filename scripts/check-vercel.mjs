import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
let env;
try {
  env = parseEnv(readFileSync(".vercel.env", "utf8"));
} catch {
  console.error("Missing .vercel.env. See the Vercel section in README.md.");
  process.exit(1);
}
const errors = [];
function check(valid, message) {
  if (!valid) errors.push(message);
}
const origin = URL.parse(env.APP_URL || "");
const db = URL.parse(env.DATABASE_URL || "");
check(
  origin?.protocol === "https:" &&
    origin.origin === env.APP_URL.replace(/\/$/, ""),
  "APP_URL must be the HTTPS production origin",
);
check(
  db &&
    ["postgres:", "postgresql:"].includes(db.protocol) &&
    db.hostname &&
    db.pathname.length > 1,
  "DATABASE_URL needs a PostgreSQL host and database",
);
check(env.DEMO_MODE === "false", "Set DEMO_MODE=false");
check(
  env.GOOGLE_CLIENT_ID?.endsWith(".apps.googleusercontent.com"),
  "Missing Google web client ID",
);
check(!!env.GOOGLE_CLIENT_SECRET, "Missing Google client secret");
for (const field of ["OAUTH_SECRET", "CRON_SECRET"])
  check(
    env[field]?.length >= 32,
    field + " must contain at least 32 characters",
  );
check(
  env.OAUTH_SECRET !== env.CRON_SECRET,
  "Choose different signing and cron secrets",
);
if (env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_SECRET)
  check(
    env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") && env.RAZORPAY_KEY_SECRET,
    "Supply a matched live Razorpay pair or leave both blank",
  );
else console.log("Online payments disabled");
for (const key of ["ROUTING_URL", "OPS_WEBHOOK_URL"]) {
  if (env[key])
    check(URL.parse(env[key])?.protocol === "https:", key + " must use HTTPS");
  else
    console.log(
      key === "ROUTING_URL"
        ? "Using the public OSRM endpoint"
        : "Support tickets stored without webhook delivery",
    );
}
for (const message of errors) console.error("• " + message);
if (errors.length) process.exitCode = 1;
else
  console.log(
    "Configuration format passed. Verify connectivity and sign-in separately.",
  );
