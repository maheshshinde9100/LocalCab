import { chromium } from "@playwright/test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const origin = "http://localhost:3056";
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    permissions: ["geolocation"],
    geolocation: { latitude: 19.9975, longitude: 73.7898 },
  });
  const post = async (op, input = {}) => {
    const r = await page.request.post(origin + "/api", {
      headers: { Origin: origin },
      data: { op, ...input },
    });
    const body = await r.json();
    if (!r.ok()) throw Error(op + " " + (body.error || body.data?.error));
    return body.data;
  };
  const init = await post("init");
  assert.ok(
    init.demo && init.payments === "test",
    "Requires local demo with Razorpay test keys",
  );
  await post("signup", {
    name: "Test Passenger",
    email: randomUUID() + "@example.com",
    password: randomUUID(),
  });
  const pickup = { name: "Nashik centre", lat: 19.9975, lng: 73.7898 },
    dropoff = { name: "Nashik Road", lat: 19.9485, lng: 73.8414 };
  const q = await post("quote", { city: "Nashik", pickup, dropoff });
  const { id } = await post("book", {
    id: q.id,
    mode: "AUTO",
    payment: "razorpay",
  });
  const driver = (await post("inbox")).driver.id;
  for (const op of ["accept", "ping", "arrive"])
    await post(op, { id, driver, point: pickup });
  await post("verify", { id, otp: (await post("inbox")).otp });
  await post("finish", { id, driver });
  await page.goto(origin + "/trip/" + id, { waitUntil: "domcontentloaded" });
  await page.getByText("Razorpay · Test mode", { exact: false }).waitFor();
  await page.locator(".settle button").click();
  await page
    .locator("iframe.razorpay-checkout-frame")
    .waitFor({ timeout: 25000 });
  await page.waitForTimeout(4500);
  const frame = page.frameLocator("iframe.razorpay-checkout-frame");
  await page.screenshot({ path: "test-results/checkout.png" });
  console.log(
    "PASS Razorpay test checkout mounted for a completed Nashik auto ride",
  );
  if (process.env.TEST_BANK === "1") {
    await frame.getByPlaceholder("Mobile number").first().fill("9000090000");
    await page.waitForTimeout(2400);
    const banking = frame.getByText("Netbanking", { exact: true }).first();
    if (!(await banking.isVisible()))
      await frame
        .getByText("Continue", { exact: true })
        .first()
        .click({ timeout: 4000 });
    await banking.click({ timeout: 7000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: "test-results/options.png" });
    const bank = frame.getByText(/Canara Bank/).first();
    await bank.click({ timeout: 5000 });
    await page.waitForTimeout(4500);
    const popup = page.context().pages().at(-1);
    await popup.screenshot({ path: "test-results/bank.png" });
    assert.ok(
      popup !== page && new URL(popup.url()).hostname.endsWith(".razorpay.com"),
    );
    {
      await popup
        .getByText("Success", { exact: true })
        .first()
        .click({ timeout: 8000 });
      await page.getByText("Payment confirmed", { exact: false }).waitFor();
      console.log("PASS simulated bank payment captured");
    }
  }
} finally {
  await browser.close();
}
