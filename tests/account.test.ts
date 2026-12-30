import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { authenticate, identify, logout } from "../lib/auth";
import { transaction } from "../lib/db";
import { payment } from "../lib/payments";
import { service } from "../lib/service";
import { places, cityNames } from "../lib/model";
process.env.LOCAL_DB = "memory://";
process.env.ROUTING_URL = "http://127.0.0.1:1";
test("password verification, account ownership and session revocation", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const credentials = {
    email: "test@example.com",
    password: "demo-test-passphrase",
  };
  const { token } = await authenticate({
    ...credentials,
    name: "Test Rider",
    op: "signup",
  });
  const user = await identify(token);
  assert.equal(user.email, credentials.email);
  await assert.rejects(
    authenticate({ ...credentials, op: "login", password: "wrong-password" }),
  );
  await logout(token);
  assert.equal(await identify(token), null);
  const fresh = await authenticate({ ...credentials, op: "login" });
  assert.equal((await identify(fresh.token)).id, user.id);
});
test("every city has eligible demo vehicles and valid route points", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const drivers = await transaction((q) => q("SELECT city,modes FROM drivers"));
  for (const city of cityNames) {
    for (const mode of ["AC", "NON_AC", "AUTO", "BIKE"])
      assert.ok(drivers.some((d) => d.city === city && d.modes.includes(mode)));
    const [pickup, dropoff] = places(city);
    const quote = await service("visitor", "", {
      op: "quote",
      city,
      pickup,
      dropoff,
    });
    assert.ok(quote.BIKE.total > 0 && quote.AUTO.total > 0);
  }
});
test("rider-only code, post-AC amount and captured Razorpay payment", async () => {
  assert.ok(!process.env.DATABASE_URL);
  const [pickup, dropoff] = places("Thane");
  const call = (op: string, args = {}) => service("payer", "", { op, ...args });
  const quote = await call("quote", { city: "Thane", pickup, dropoff });
  const { id } = await call("book", {
    id: quote.id,
    mode: "AC",
    payment: "razorpay",
  });
  const driver = (await call("inbox")).driver.id;
  const act = (op: string, args = {}) => call(op, { id, driver, ...args });
  await act("accept");
  await assert.rejects(act("verify", { otp: "1234" }));
  await act("ping", { point: pickup });
  await act("arrive");
  const { otp } = await call("inbox");
  await assert.rejects(service("somebody-else", "", { op: "verify", id, otp }));
  await act("verify", { otp });
  await assert.rejects(act("verify", { otp }));
  await act("ac", { on: false });
  process.env.RAZORPAY_KEY_ID = "rzp_test_example";
  process.env.RAZORPAY_KEY_SECRET = "example";
  const checkout = () => payment("payer", { id, op: "checkout", amount: 1 });
  await assert.rejects(checkout());
  await act("finish");
  const saved = global.fetch;
  let calls = 0;
  const proof = {
    id: "pay_1",
    order_id: "order_1",
    status: "authorized",
    captured: false,
    amount: quote.NON_AC.total * 100,
    currency: "INR",
  };
  global.fetch = async (url, init) => {
    if (String(url).endsWith("/orders")) {
      calls++;
      assert.equal(
        JSON.parse(String(init?.body)).amount,
        quote.NON_AC.total * 100,
      );
      return Response.json({
        id: "order_1",
        amount: proof.amount,
        currency: "INR",
      });
    }
    if (String(url).endsWith("/payments")) return Response.json({ items: [] });
    return Response.json(proof);
  };
  try {
    await assert.rejects(payment("another", { id, op: "checkout" }));
    await checkout();
    await checkout();
    assert.equal(calls, 1);
    const confirm = (signature: string) =>
      payment("payer", {
        id,
        op: "confirmPayment",
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signature,
      });
    await assert.rejects(confirm("0".repeat(64)));
    const signature = createHmac("sha256", "example")
      .update("order_1|pay_1")
      .digest("hex");
    await assert.rejects(confirm(signature));
    proof.status = "captured";
    proof.captured = true;
    proof.amount++;
    await assert.rejects(confirm(signature));
    proof.amount--;
    assert.ok((await confirm(signature)).paid);
    assert.ok((await checkout()).paid);
    assert.ok((await act("read")).paid);
  } finally {
    global.fetch = saved;
  }
});
