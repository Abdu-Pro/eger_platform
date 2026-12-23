import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = "http://127.0.0.1:3314";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const routes = [
  "/",
  "/colleges",
  "/colleges/northfield",
  "/compare",
  "/scholarships",
  "/app/colleges",
  "/app/applications/northfield",
  "/admissions",
  "/tests/sat",
  "/tests/english",
  "/sign-in",
  "/app/settings",
  "/staff/content",
  "/staff/content/meadow",
];
assert.equal(routes.length, 14);
fs.mkdirSync("test-results", { recursive: true });
let checked = 0;
const errors = [];
try {
  for (const width of [390, 1440, 320, 768]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(base + "/"))
        errors.push(r.url());
    });
    const by = (role, name) =>
      page
        .getByRole(role, { name, exact: true })
        .filter({ visible: true })
        .first();
    const click = async (name) => by("link", name).click();
    const check = async () => {
      await page.locator("h1").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator("h1:visible").count(), 1);
      let overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1) errors.push([width, page.url(), overflow]);
    };
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: theme });
      for (const route of [
        ...routes,
        "/colleges/harbor",
        "/colleges/meadow",
        "/colleges/cedar",
      ]) {
        const res = await page.goto(base + route, {
          waitUntil: "domcontentloaded",
        });
        assert.equal(res.status(), 200, route);
        await page.waitForSelector(
          'body[data-theme="' + (theme === "dark" ? "onyx" : "light") + '"]',
        );
        await check();
        checked++;
        if (
          [390, 1440].includes(width) &&
          ["/", "/colleges", "/app/colleges"].includes(route)
        )
          await page.screenshot({
            path:
              "test-results/" +
              width +
              theme +
              route.split("/").join("-") +
              ".png",
          });
      }
      await page.goto(base);
      await page.waitForSelector("body[data-theme]");
      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.textContent),
        "Skip to content",
      );
      await page.keyboard.press("Enter");
      await page.waitForSelector("main:focus");
      const picker = by("combobox", "Appearance");
      await picker.selectOption(theme === "light" ? "dark" : "light");
      await page.waitForSelector(
        'body[data-theme="' + (theme === "light" ? "onyx" : "light") + '"]',
      );
      await picker.selectOption("system");
      await page.locator("#discover-search input").fill("Northfield");
      await page.locator("#discover-search input").press("Enter");
      await page.waitForURL("**/colleges?q=Northfield");
      await page.locator(".college-row").first().waitFor();
      assert.equal(await page.locator(".college-row").count(), 1);
      const input = page.getByRole("searchbox");
      await input.fill("xyz123");
      await by("button", "Reset search").click();
      await page.getByLabel("Funding evidence").selectOption("unknown");
      assert.equal(await page.locator(".college-row").count(), 1);
      await by("button", "Clear filters").click();
      for (const college of ["Northfield University", "Harbor College"]) {
        const box = by("checkbox", "Compare " + college);
        await box.focus();
        await page.keyboard.press("Space");
      }
      assert.ok(await by("checkbox", "Compare Meadow Institute").isDisabled());
      await click("Compare two →");
      await page.locator("table").waitFor();
      await check();
      assert.equal(await page.locator("tbody tr").count(), 7);
      await page.locator("summary").first().click();
      await by("button", "Save Northfield University").click();
      await click("View my plan →");
      await click("Open checklist");
      await page.getByLabel("Personal target date").fill("2027-01-01");
      await page.getByRole("checkbox").check();
      await click("Return to my plan");
      await click("Open checklist");
      assert.equal(
        await page.getByLabel("Personal target date").inputValue(),
        "2027-01-01",
      );
      assert.ok(await page.getByRole("checkbox").isChecked());
      await click("Return to my plan");
      await page.waitForURL("**/app/colleges");
      await by("link", "Open checklist").waitFor();
      await page.reload();
      await page.getByText(/No saved colleges/).waitFor();
      // Visit the public home entry and verify the funding journey with no account.
      await page.goto(base);
      await page.waitForSelector("body[data-theme]");
      await click("Browse scholarships");
      const cards = page.locator(".funding-card");
      await cards.first().waitFor();
      assert.equal(await cards.count(), 4);
      const harbor = page.getByRole("article", {
        name: "Harbor College funding",
      });
      assert.match(await harbor.innerText(), /Full tuition/);
      assert.match(await harbor.innerText(), /Excluded/);
      assert.match(await harbor.innerText(), /20 Feb 2027/);
      assert.equal(await page.locator('main a[href^="http"]').count(), 0);
      const missing = page
        .getByRole("article", { name: "Meadow Institute funding" })
        .locator("summary")
        .first();
      await missing.focus();
      await page.keyboard.press("Enter");
      await page
        .getByText(/No source or review date/)
        .filter({ visible: true })
        .first()
        .waitFor();
      assert.match(
        await page
          .getByRole("article", { name: "Cedar Arts College funding" })
          .innerText(),
        /ineligible/,
      );
      const reviewed = harbor.locator("summary").first();
      await reviewed.click();
      assert.match(await harbor.innerText(), /Sample review/);
      await check();
      if (width === 1440 || width === 390)
        await page.screenshot({
          path: "test-results/" + width + theme + "-funding.png",
          fullPage: true,
        });
      await harbor.locator("footer a").click();
      await page.waitForURL("**/colleges/harbor");
      await page.locator(".dossier").waitFor();
      await page.getByText("Stale sample", { exact: true }).first().click();
      await page
        .getByText(/Archived handbook/)
        .filter({ visible: true })
        .first()
        .waitFor();
      await check();
      if (width === 1440 || width === 390)
        await page.screenshot({
          path: "test-results/" + width + theme + "-profile.png",
          fullPage: true,
        });
      await by("button", "Save Harbor College").click();
      await page.locator('main a[href="/app/colleges"]').click();
      await by("link", "Open checklist").waitFor();
      assert.match(await page.locator("main").innerText(), /Harbor College/);
      await page.reload();
      await page.getByText(/No saved colleges/).waitFor();

      console.log(width, theme, checked, errors.slice(0, 4));
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
