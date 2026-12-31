import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createHash, sign } from "node:crypto";
import { beginGoogle, finishGoogle, googleSession } from "../lib/google";
import { authenticate, identify } from "../lib/auth";
process.env.LOCAL_DB = "memory://";
const settings = {
  origin: "https://rides.example",
  id: "test-client",
  secret: "test-secret",
  signing: "x".repeat(64),
};
test("Google OAuth checks PKCE, state, signature, nonce and verified email with a mock provider", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const { cookie, url } = await beginGoogle(settings, "//untrusted.example");
  const query = url.searchParams;
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(
    query.get("redirect_uri"),
    settings.origin + "/api/auth/google/callback",
  );
  assert.equal(query.get("code_challenge_method"), "S256");
  const callback = new URLSearchParams({
    code: "example",
    state: query.get("state")!,
  });
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const jwk = {
    ...publicKey.export({ format: "jwk" }),
    kid: "mock",
    alg: "RS256",
  };
  const encode = (data: object) =>
    Buffer.from(JSON.stringify(data)).toString("base64url");
  const original = global.fetch;
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    sub: "google-1",
    email: "rider@example.org",
    email_verified: true,
    name: "Rider",
    nonce: query.get("nonce"),
    iss: "https://accounts.google.com",
    aud: settings.id,
    exp: now + 60,
    iat: now,
  };
  let validSignature = true;
  global.fetch = async (input, init) => {
    if (String(input).endsWith("/certs")) return Response.json({ keys: [jwk] });
    assert.equal(String(input), "https://oauth2.googleapis.com/token");
    const verifier = new URLSearchParams(String(init?.body)).get(
      "code_verifier",
    )!;
    assert.equal(
      createHash("sha256").update(verifier).digest("base64url"),
      query.get("code_challenge"),
    );
    const payload =
      encode({ alg: "RS256", kid: "mock" }) + "." + encode(claims);
    const signature = sign("RSA-SHA256", Buffer.from(payload), privateKey);
    if (!validSignature) signature[0] ^= 1;
    return Response.json({
      access_token: "abc",
      token_type: "Bearer",
      id_token: payload + "." + signature.toString("base64url"),
    });
  };
  try {
    const complete = () => finishGoogle(settings, cookie, callback);
    await assert.rejects(finishGoogle(settings, "bad" + cookie, callback));
    await assert.rejects(
      finishGoogle(
        settings,
        cookie,
        new URLSearchParams({ state: "wrong", code: "test" }),
      ),
    );
    validSignature = false;
    await assert.rejects(complete());
    validSignature = true;
    claims.nonce = "wrong";
    await assert.rejects(complete());
    claims.nonce = query.get("nonce");
    claims.email_verified = false;
    await assert.rejects(complete());
    claims.email_verified = true;
    const result = await complete();
    assert.equal(result.target, "/");
    const user = await identify(result.token);
    assert.equal(user.google, true);
    assert.equal((await identify(await googleSession(claims))).id, user.id);
  } finally {
    global.fetch = original;
  }
});
test("password account linking requires its authenticated rider", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const email = "owner@example.com";
  const { token } = await authenticate({
    op: "signup",
    email,
    name: "Owner",
    password: "example-password",
  });
  const rider = await identify(token);
  const claims = { email, email_verified: true, sub: "google-owner" };
  await assert.rejects(googleSession(claims));
  await assert.rejects(googleSession(claims, "wrong-rider"));
  assert.equal(
    (await identify(await googleSession(claims, rider.id))).id,
    rider.id,
  );
});
