import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:3314";
const browser = await chromium.launch({
  channel: "chrome", headless: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
});
let remote = 0, pageErrors = 0;
async function open() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  const net = { offline: false };
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin !== base) { remote++; return route.abort(); }
    return net.offline ? route.abort("internetdisconnected") : route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", () => pageErrors++);
  return { context, page, net };
}
const hydrated = async (page) => {
  await page.waitForLoadState("load");
  await page.locator("body[data-theme]").waitFor();
};
async function tabTo(page, target) {
  await target.waitFor();
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  assert.fail("Target is not reachable with Tab");
}
const link = (page) => page.getByRole("link", { name: "Pine Junction University", exact: true });
const search = (page) => page.getByRole("searchbox", { name: "Search colleges or programs", exact: true });

try {
  const { context, page } = await open();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  const throttle = (latency, bytes, rate) => Promise.all([
    cdp.send("Network.emulateNetworkConditions", { offline: false, latency, downloadThroughput: bytes, uploadThroughput: bytes }),
    cdp.send("Emulation.setCPUThrottlingRate", { rate }),
  ]);
  await page.addInitScript(() => {
    const names = /^(Northfield University|Harbor College|Meadow Institute|Cedar Arts College|Pine Junction University)$/;
    const poll = () => {
      const el = [...document.querySelectorAll(".college-row h2")].find((h) => names.test(h.textContent.trim()) &&
        h.getBoundingClientRect().width > 0 && h.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      if (!el) return requestAnimationFrame(poll);
      requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        window.firstHeading = { ms: performance.now(), inViewport: box.top < innerHeight && box.bottom > 0 };
      });
    };
    requestAnimationFrame(poll);
  });
  await throttle(150, 1_600_000 / 8, 4);
  const response = await page.goto(base + "/colleges", { waitUntil: "commit" });
  assert.equal(response.status(), 200);
  const timing = await (await page.waitForFunction(() => window.firstHeading)).jsonValue();
  console.log(`First college heading: ${Math.round(timing.ms)} ms; ${timing.ms <= 3000 ? "within" : "OVER"} 3000 ms goal (advisory); in first viewport: ${timing.inViewport}`);
  await throttle(0, -1, 1);
  await hydrated(page);
  assert.equal(await page.evaluate(() => innerWidth), 390);
  assert.ok(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches));
  assert.match(await page.locator("html").getAttribute("lang"), /^en(-|$)/);
  await page.locator("h1:visible").waitFor();
  assert.equal(await page.locator("h1:visible").count(), 1);
  await page.getByRole("heading", { level: 1, name: "Explore colleges", exact: true }).waitFor();
  const rows = page.locator(".college-row"), total = await rows.count();
  await tabTo(page, search(page));
  await page.keyboard.type("xyz123");
  await page.getByText("No matches.").waitFor();
  assert.equal(await rows.count(), 0);
  await tabTo(page, page.getByRole("button", { name: "Reset search", exact: true }));
  await page.keyboard.press("Enter");
  await link(page).waitFor();
  assert.equal(await search(page).inputValue(), "");
  assert.equal(await rows.count(), total);
  await tabTo(page, link(page));
  await page.keyboard.press("Enter");
  await page.waitForURL(base + "/colleges/pine-junction");
  await page.getByRole("heading", { level: 1, name: "Pine Junction University", exact: true }).waitFor();
  await context.close();

  // Fresh context: loaded search works offline; a document reload fails.
  const off = await open();
  await off.page.goto(base + "/colleges");
  await hydrated(off.page);
  off.net.offline = true;
  await off.context.setOffline(true);
  await tabTo(off.page, search(off.page));
  await off.page.keyboard.type("Pine Junction");
  await off.page.locator(".college-row").nth(1).waitFor({state:"detached"});
  await link(off.page).waitFor();
  assert.equal(await off.page.locator(".college-row").count(), 1);
  await assert.rejects(off.page.reload(), /ERR_INTERNET_DISCONNECTED/);
  await off.context.close();

  assert.equal(remote, 0, "Unexpected non-loopback request");
  assert.equal(pageErrors, 0, "Uncaught page error");
  console.log("Staging checks passed");
} finally {
  await browser.close();
}
