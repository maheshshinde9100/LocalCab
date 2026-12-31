import * as oidc from "openid-client";
import {
  createHmac,
  timingSafeEqual,
  randomUUID,
  randomBytes,
  createHash,
} from "node:crypto";
import { z } from "zod";
import { transaction } from "./db";
import { Problem } from "./service";

export const callbackPath = "/api/auth/google/callback";
export function googleSettings() {
  const { APP_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, OAUTH_SECRET } =
    process.env;
  if (
    !APP_URL ||
    !GOOGLE_CLIENT_ID ||
    !GOOGLE_CLIENT_SECRET ||
    !OAUTH_SECRET ||
    OAUTH_SECRET.length < 32
  )
    return;
  const url = URL.parse(APP_URL);
  if (
    !url ||
    url.origin !== APP_URL.replace(/\/$/, "") ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        !process.env.VERCEL &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      ))
  )
    return;
  return {
    origin: url.origin,
    id: GOOGLE_CLIENT_ID,
    secret: GOOGLE_CLIENT_SECRET,
    signing: OAUTH_SECRET,
  };
}
type Settings = NonNullable<ReturnType<typeof googleSettings>>;
function client(settings: Settings) {
  const config = new oidc.Configuration(
    {
      issuer: "https://accounts.google.com",
      authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
      token_endpoint: "https://oauth2.googleapis.com/token",
      jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
    },
    settings.id,
    settings.secret,
  );
  config.timeout = 10;
  oidc.enableNonRepudiationChecks(config);
  return config;
}
function sign(data: string, config: Settings) {
  return createHmac("sha256", config.signing).update(data).digest();
}
export async function beginGoogle(
  config: Settings,
  next: string,
  link?: string,
) {
  const verifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState(),
    nonce = oidc.randomNonce();
  const target =
    /^\/(?:rides|driver|account|trip\/[a-f0-9-]{36}|dispute\/[a-f0-9-]{36})?$/.test(
      next,
    )
      ? next
      : "/";
  const payload = Buffer.from(
    JSON.stringify({
      verifier,
      state,
      nonce,
      target,
      link,
      expires: Date.now() + 600000,
    }),
  ).toString("base64url");
  return {
    cookie: payload + "." + sign(payload, config).toString("base64url"),
    url: oidc.buildAuthorizationUrl(client(config), {
      redirect_uri: config.origin + callbackPath,
      scope: "openid email profile",
      prompt: "select_account",
      state,
      nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
    }),
  };
}
export async function finishGoogle(
  config: Settings,
  cookie: string,
  params: URLSearchParams,
  currentId?: string,
) {
  const [payload, signature] = cookie.split(".");
  const mac = Buffer.from(signature || "", "base64url");
  if (mac.length !== 32 || !timingSafeEqual(mac, sign(payload, config)))
    throw new Problem("Expired login");
  const flow = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (flow.expires <= Date.now() || (flow.link && flow.link !== currentId))
    throw new Problem("Expired login");
  const callback = new URL(config.origin + callbackPath);
  callback.search = params.toString();
  const tokens = await oidc.authorizationCodeGrant(client(config), callback, {
    expectedState: flow.state,
    expectedNonce: flow.nonce,
    pkceCodeVerifier: flow.verifier,
  });
  return {
    token: await googleSession(tokens.claims(), flow.link),
    target: flow.target,
  };
}
export async function googleSession(claims: unknown, link?: string) {
  const { sub, email, name } = z
    .object({
      sub: z.string().min(1).max(255),
      email: z.string().trim().email().max(254).toLowerCase(),
      email_verified: z.literal(true),
      name: z.string().optional(),
    })
    .parse(claims);
  const token = randomBytes(32).toString("hex");
  await transaction(async (q) => {
    const [known] = await q(
      "SELECT rider FROM google_accounts WHERE subject=$1",
      [sub],
    );
    let id = known?.rider;
    if (link && id && link !== id) throw new Problem("Account mismatch");
    if (!id) {
      const [existing] = await q(
        "SELECT id FROM accounts WHERE email=$1 FOR UPDATE",
        [email],
      );
      // Password signups have not proved ownership of their email address.
      if (existing && existing.id !== link) throw new Problem("Use password");
      if (link && link !== existing?.id) throw new Problem("Account mismatch");
      id = link || randomUUID();
      if (!link) {
        await q("INSERT INTO riders(id) VALUES($1)", [id]);
        await q(
          "INSERT INTO accounts(id,email,name,salt,password) VALUES($1,$2,$3,$4,$5)",
          [
            id,
            email,
            name?.trim().slice(0, 64) || email.split("@")[0],
            randomBytes(16).toString("hex"),
            randomBytes(64).toString("hex"),
          ],
        );
      }
      await q("INSERT INTO google_accounts(subject,rider) VALUES($1,$2)", [
        sub,
        id,
      ]);
    }
    await q("INSERT INTO sessions VALUES($1,$2,now()+interval '30 days')", [
      createHash("sha256").update(token).digest("hex"),
      id,
    ]);
  });
  return token;
}
