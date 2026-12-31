import {
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { z } from "zod";
import { transaction } from "./db";
import { Problem } from "./service";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (e, key) => (e ? reject(e) : resolve(key)),
    ),
  );
export async function identify(session: string) {
  if (!session) return null;
  const [user] = await transaction((q) =>
    q(
      "SELECT a.id,a.name,a.email,EXISTS(SELECT 1 FROM google_accounts g WHERE g.rider=a.id) AS google, EXISTS(SELECT 1 FROM drivers d WHERE d.account=a.id) AS driver FROM accounts a JOIN sessions s ON a.id=s.rider WHERE s.token=$1 AND s.expires>now()",
      [digest(session)],
    ),
  );
  return user ?? null;
}
export async function logout(session: string) {
  await transaction((q) =>
    q("DELETE FROM sessions WHERE token=$1", [digest(session)]),
  );
}
export async function authenticate(body: unknown) {
  const { op, email, password, name } = z
    .object({
      op: z.enum(["login", "signup"]),
      email: z.string().trim().toLowerCase().email().max(254),
      password: z.string().min(10).max(128),
      name: z.string().trim().min(2).max(64).optional(),
    })
    .parse(body);
  const [rate] = await transaction((q) =>
    q(
      `INSERT INTO login_limits(email,hits,reset_at) VALUES($1,1,now()+interval '10 minutes')
 ON CONFLICT(email) DO UPDATE SET hits=CASE WHEN login_limits.reset_at<now() THEN 1 ELSE login_limits.hits+1 END,reset_at=CASE WHEN login_limits.reset_at<now() THEN excluded.reset_at ELSE login_limits.reset_at END RETURNING hits`,
      [digest(email)],
    ),
  );
  if (rate.hits > 10)
    throw new Problem("Too many attempts. Try again in 10 minutes.");
  const [account] = await transaction((q) =>
    q("SELECT * FROM accounts WHERE email=$1", [email]),
  );
  const salt = account?.salt ?? randomBytes(16).toString("hex");
  const derived = await derive(password, salt);
  const token = randomBytes(32).toString("hex");
  const id = account?.id ?? randomUUID();
  if (
    op === "login" &&
    (!account ||
      !timingSafeEqual(derived, Buffer.from(account.password, "hex")))
  )
    throw new Problem("Check your email and password.");
  if (op === "signup" && (!name || account))
    throw new Problem("Unable to create account. Check your name or log in.");
  await transaction(async (q) => {
    if (op === "signup") {
      await q("INSERT INTO riders(id) VALUES($1)", [id]);
      const rows = await q(
        "INSERT INTO accounts VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id",
        [id, email, name, salt, derived.toString("hex")],
      );
      if (!rows.length) throw new Problem("Email already registered.");
    }
    await q("INSERT INTO sessions VALUES($1,$2,now()+interval '30 days')", [
      digest(token),
      id,
    ]);
    await q("DELETE FROM login_limits WHERE email=$1", [digest(email)]);
  });
  return { token, user: { email, name: account?.name ?? name } };
}
