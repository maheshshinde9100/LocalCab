import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 820 },
    permissions: ["geolocation"],
    geolocation: { latitude: 18.5285, longitude: 73.8744 },
  });
  const tab = async (path) => {
    const p = await ctx.newPage();
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
    });
    p.on("pageerror", (e) => console.log("page error", e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 150));
    });
    p.setDefaultTimeout(18000);
    await p.goto("http://localhost:3056" + path, {
      waitUntil: "domcontentloaded",
    });
    return p;
  };
  const rider = await tab("/");
  const click = (p, text) =>
    p.getByText(text, { exact: false }).first().click();
  await rider.getByText("Book AC Cab").waitFor();
  await rider.waitForTimeout(6500);
  console.log("Map:", await rider.locator(".credits").innerText());
  await rider.screenshot({ path: "test-results/desktop.png" });
  await rider.setViewportSize({ width: 390, height: 844 });
  await rider.waitForTimeout(1800);
  await rider.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await click(rider, "Book AC Cab");
  await rider.getByText("Pickup OTP").waitFor();
  const otp = await rider.locator(".otp").innerText();
  const d = await tab("/driver");
  await click(d, "Accept request");
  const ping = d.waitForResponse((res) =>
    res.request().postData()?.includes('"op":"ping"'),
  );
  await click(d, "Simulate drive to pickup");
  assert.ok((await ping).ok());
  await d.locator("article[aria-busy=false]").waitFor();
  await click(d, "Mark arrived");
  await d.getByPlaceholder("Rider OTP").fill(otp);
  await click(d, "Verify & start");
  await rider.getByText("Is the AC running?").waitFor();
  await rider.screenshot({ path: "test-results/ac-check.png", fullPage: true });
  await click(rider, "No · Reduce");
  await rider.getByText("Non-AC price applied", { exact: false }).waitFor();
  await ctx.setOffline(true);
  try {
    await rider.reload({ waitUntil: "domcontentloaded" });
    await rider.getByText("Offline · Last saved receipt").waitFor();
    assert.ok((await rider.locator("pre").innerText()).includes(otp));
    console.log("PASS offline receipt");
  } finally {
    await ctx.setOffline(false);
  }
  await rider.reload({ waitUntil: "domcontentloaded" });
  await click(rider, "Driver asked for extra");
  await rider.getByText("Incident saved").waitFor();
  await rider.getByLabel("Close", { exact: true }).click();
  await click(rider, "Safety & sharing");
  await rider.getByText("Create tracking link").waitFor();
  await rider.waitForTimeout(500);
  await rider.screenshot({
    path: "test-results/safety.png",
    fullPage: true,
    animations: "disabled",
  });
  await click(rider, "Create tracking");
  const url = await rider.locator("aside input").inputValue();
  const contact = await browser.newPage();
  await contact.goto(url, { waitUntil: "domcontentloaded" });
  await contact.getByText("On your way").waitFor();
  assert.equal(await contact.locator(".otp").count(), 0);
  await contact.close();
  await rider.getByLabel("Close", { exact: true }).click();
  await click(rider, "Escalate to support");
  await rider
    .getByText("High-priority ticket saved", { exact: false })
    .waitFor();
  await rider.getByLabel("Close", { exact: true }).click();
  await click(d, "Complete ride");
  await click(rider, "₹30");
  await rider.getByText("Cash tip recorded", { exact: false }).waitFor();
  await click(rider, "Printable dispute");
  await rider.getByText("Extra cash reports").waitFor();
  console.log("PASS rider, driver, contact, dispute");
} finally {
  await browser.close();
}
