import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const origin = "http://localhost:3056";
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    permissions: ["geolocation"],
    geolocation: { latitude: 18.5285, longitude: 73.8744 },
  });
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = async (op, body = {}) => {
    const result = await page.request.post(origin + "/api", {
      headers: { Origin: origin },
      data: { op, ...body },
    });
    assert.equal(result.ok(), true);
    return (await result.json()).data;
  };
  const init = await api("init");
  assert.equal(init.demo, true);
  if (init.google) {
    const start = await page.request.get(
      origin + "/api/auth/google?next=/account",
      { maxRedirects: 0 },
    );
    const provider = new URL(start.headers().location);
    assert.equal(provider.origin, "https://accounts.google.com");
    assert.equal(
      provider.searchParams.get("redirect_uri"),
      origin + "/api/auth/google/callback",
    );
    const callback = await page.request.get(
      origin + "/api/auth/google/callback?error=access_denied",
      { maxRedirects: 0 },
    );
    assert.equal(callback.headers().location, origin + "/?login&google=failed");
    assert.ok(
      !(await page.context().cookies()).some((c) => c.name === "google_flow"),
    );
    console.log("PASS OAuth authorization redirect and cancelled callback");
  }
  await api("signup", {
    name: "Test Rider",
    email: crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID(),
  });
  const visit = (path) =>
    page.goto(origin + path, { waitUntil: "domcontentloaded" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await visit("/");
  await page.getByText(/Book AC Cab/).waitFor();
  for (const [i, name] of ["AC", "NON_AC", "AUTO", "BIKE"].entries()) {
    await page.locator(".choice").nth(i).click();
    await page
      .getByLabel("Selected vehicle · " + name, { exact: true })
      .locator(".model img")
      .waitFor();
  }
  await button("Switch to 2D").click();
  await page.locator(".moving > img").waitFor();
  await button("Switch to 3D").click();
  await page.locator(".model img").waitFor();
  await page.locator(".fields button").nth(1).click();
  await button("Work").click();
  await button("Replace Work").waitFor();
  await button("Close").click();
  await visit("/account");
  await page.getByText("Koregaon Park · Pune").waitFor();
  await page.screenshot({ path: "test-results/profile.png" });
  await button("Remove Work").click();
  await page.getByText(/Choose a pickup or drop-off/).waitFor();
  console.log("PASS vehicle symbols, 2D/3D, saved places");
  await visit("/");
  await page.locator(".choice").nth(3).click();
  await page.getByText(/Book Bike/).click();
  await page.getByText("Use automatic demo driver").click();
  const code = await page.getByText(/Enter code [0-9]{4}/).textContent();
  await page.getByPlaceholder("Ride code").fill(code.match(/[0-9]{4}/)[0]);
  await page.getByText("Start ride", { exact: true }).click();
  await page.getByText("On your way").waitFor();
  await visit("/");
  await page.getByText("Resume your ride").click();
  await page.getByText("Ride complete").waitFor({ timeout: 50000 });
  await button("5 stars").click();
  await page.getByText("Your rating", { exact: true }).waitFor();
  await visit("/rides");
  await page.getByText(/Bike · Ride complete/).click();
  await page.getByText("Book this route again").click();
  await page.getByText(/Book Bike/).click();
  await button("Cancel ride · Free").click();
  await button("Keep my ride").click();
  await button("Cancel ride · Free").click();
  await button("Confirm cancellation · Free").click();
  await page.getByText("Cancelled for free").waitFor();
  for (const path of ["/about", "/safety", "/help"]) {
    await visit(path);
    await page.locator("h1").waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS automatic trip, resume, rating, ride history, rebook, help pages",
  );
} finally {
  await browser.close();
}
