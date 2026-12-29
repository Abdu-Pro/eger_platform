import {pathToFileURL} from "node:url";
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
  "/tests", "/tests/english?exam=ielts", "/tests/english?exam=det", "/colleges/pine-junction", "/student/tests",
  "/tests/sat",
  "/tests/english",
  "/sign-in",
  "/app/settings",
  "/staff/content",
  "/staff/content/meadow",
];
assert.equal(routes.length, 19);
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
      const exampleRow = page.locator(".college-row").filter({hasText:"Pine Junction University"});
      const copy = await exampleRow.innerText();
      assert.match(copy, /No award guaranteed/);
      assert.ok(copy.includes("05 Jan 2027") && copy.includes("15 Jan 2027"));
      if (width === 390 || width === 1440) {
        await page.screenshot({path: "test-results/readiness-" + width + "-" + theme + ".png", fullPage:true});
      }
      for (const college of ["Northfield University", "Harbor College"]) {
        const box = by("checkbox", "Compare " + college);
        await box.focus();
        await page.keyboard.press("Space");
      }
      assert.ok(await by("checkbox", "Compare Meadow Institute").isEnabled());
      await click("Compare two →");
      await page.locator("table").waitFor();
      await check();
      assert.equal(await page.locator("tbody tr").count(), 14);
      await page.locator("summary").first().click();
      await by("button", "Save Northfield University").click();
      await click("View my plan →");
      await by("button","Clear selection").click();
      await by("checkbox","Compare Northfield University").press("Space");
      await click("Add a college →");
      await by("checkbox","Compare Harbor College").check();
      await by("checkbox","Compare Meadow Institute").check();
      await by("link","Compare 3 →").waitFor();
      await by("checkbox","Compare Pine Junction University").check();
      assert.ok(await by("checkbox","Compare Cedar Arts College").isDisabled());
      await by("button","Move earlier Pine Junction University").press("Enter");
      await click("Compare 4 →");
      await page.locator("table").waitFor();
      await check();
      assert.deepEqual(await page.locator("thead h2").allTextContents(),["Northfield University","Harbor College","Pine Junction University","Meadow Institute"]);
      assert.equal(await page.locator("tbody td").count(),56);
      if(width===390||width===1440){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:"test-results/compare-"+width+"-"+theme+".png"});
      }
      await by("button","Remove from comparison Meadow Institute").press("Enter");
      assert.ok(await page.locator(".choice-controls strong:focus").count());
      assert.equal(await page.locator("thead h2").count(),3);
      await by("button","Clear selection").click();
      await page.locator("table").waitFor({state:"detached"});
      await click("View my plan →");
      await click("Open checklist");
      await page.getByLabel("Personal target date").fill("2027-01-01");
      await page
        .getByRole("checkbox", { name: "Verify English requirements" })
        .check();
      await click("Return to my plan");
      await click("Open checklist");
      assert.equal(
        await page.getByLabel("Personal target date").inputValue(),
        "2027-01-01",
      );
      assert.ok(
        await page
          .getByRole("checkbox", { name: "Verify English requirements" })
          .isChecked(),
      );
      await click("Return to my plan");
      await page.waitForURL("**/app/colleges");
      await by("link", "Open checklist").waitFor();
      if(width===1440||width===390){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:"test-results/list-"+width+"-"+theme+".png"});
      }
      await click("Add a college →");
      await page.getByText("Offline reading",{exact:true}).click();
      const getCopy=async()=>{
        const request=page.waitForRequest(r=>r.url()===base+"/reading");
        const event=page.waitForEvent("download");
        await by("button","Download or refresh public copy").click();
        const headers=await (await request).allHeaders();
        assert.ok(!headers.cookie&&!headers.authorization&&!headers.referer);
        const download=await event;
        assert.equal(download.suggestedFilename(),"eger-public-v1.txt");
        const path="test-results/public.txt";
        await download.saveAs(path);
        const content=fs.readFileSync(path,"utf8");
        assert.match(content,/Pine Junction University/);
        assert.match(content,/STALE after/);
        assert.match(content,/Khan Academy/);
        assert.doesNotMatch(content,/2027-01-01|Verify English requirements|undefined|@|eyJ/);
        return content;
      };
      const copy1=await getCopy();
      await page.context().setOffline(true);
      const reader=await browser.newPage();await reader.context().setOffline(true);
      await reader.goto(pathToFileURL("test-results/public.txt").href);
      assert.equal((await reader.locator("body").textContent()).trim().split("\n").length,copy1.trim().split("\n").length);
      await reader.close();
      await by("button","Download or refresh public copy").click();
      await page.getByText(/Could not refresh/).waitFor();
      await page.context().setOffline(false);
      assert.notEqual(await getCopy(),copy1);
      fs.unlinkSync("test-results/public.txt");
      assert.equal((await page.request.get(base+"/reading?path=student")).status(),400);
      await click("My Colleges");
      await by("link","Open checklist").waitFor();
      await page.reload();
      await page.getByText(/No saved colleges/).waitFor();
      // Visit the public home entry and verify the funding journey with no account.
      await page.goto(base);
      await page.waitForSelector("body[data-theme]");
      await click("Browse scholarships");
      const cards = page.locator(".funding-card");
      await cards.first().waitFor();
      assert.equal(await cards.count(), 5);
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

      // Start from Discover and exercise the in-memory planner.
      await page.goto(base);
      await page.waitForSelector("body[data-theme]");
      await click("Explore colleges →");
      await by("button", "Save Northfield University").click();
      await by("button", "Save Harbor College").click();
      await click(width <= 800 ? "My plan" : "Student desk ↗");
      const shortlist = page.getByRole("article", {
        name: "Northfield University shortlist",
      });
      await shortlist.getByRole("link", { name: "Open checklist" }).click();
      await page.locator(".plan-grid").waitFor();
      await check();
      const admission = page.getByLabel("Personal target date");
      const aid = page.getByLabel("Funding target date");
      await admission.fill("2027-01-10");
      await aid.fill("2027-01-06");
      await page.getByText(/after the college date/).waitFor();
      assert.equal(await admission.inputValue(), "2027-01-10");
      await by("button", "Clear funding target").click();
      assert.equal(await aid.inputValue(), "");
      await aid.fill("2027-01-05");
      await page.getByText(/Same day as/).waitFor();
      const boxes = page.getByRole("checkbox");
      assert.equal(await boxes.count(), 6);
      for (const box of await boxes.all()) {
        await box.focus();
        await page.keyboard.press("Space");
      }
      await page.getByText("Checklist complete", { exact: true }).waitFor();
      await page.keyboard.press("Space");
      await page.getByText(/5 of 6 tasks/).waitFor();
      if (width === 390 || width === 1440)
        await page.screenshot({
          path: "test-results/" + width + theme + "-tasks.png",
          fullPage: true,
        });
      await click("Return to my plan");
      const record = page.getByRole("article", {
        name: "Northfield University plan",
      });
      await record.waitFor();
      await check();
      await record.getByRole("link").click();
      await page.locator(".plan-grid").waitFor();
      assert.equal(await aid.inputValue(), "2027-01-05");
      await click("Return to my plan");
      await record.waitFor();
      assert.equal(await record.count(), 1);
      if (width === 390 || width === 1440)
        await page.screenshot({
          path: "test-results/" + width + theme + "-planner.png",
          fullPage: true,
        });
      await shortlist
        .getByRole("button", { name: "Remove from shortlist" })
        .click();
      await record.waitFor();
      await by("button", "Remove plan").click();
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
      await by("button", "Remove plan").click();
      await by("button", "Confirm removal").click();
      await page
        .getByText("Application records (0)", { exact: true })
        .waitFor();
      await click("Open checklist");
      await page.locator(".plan-grid").waitFor();
      assert.equal(await admission.inputValue(), "");
      assert.equal(
        await page.locator('input[type="checkbox"]:checked').count(),
        0,
      );
      await page.reload();
      await by("button", "Start sample plan").click();
      await page.locator(".plan-grid").waitFor();
      await page.getByText(/Deadline unknown/).waitFor();
      await page.goto(base + "/app/applications/cedar");
      await by("button", "Start sample plan").click();
      await page.getByText(/No award deadline applies/).waitFor();
      assert.equal(await boxes.count(), 4);
      await check();

      await page.goto(base + "/tests");
      await page.getByText("Pine Junction University",{exact:true}).first().waitFor();
      const pine=page.locator("article").filter({hasText:"Pine Junction University"}).first();
      assert.match(await pine.innerText(),/may apply/);
      assert.match(await pine.innerText(),/Unknown/);
      await click("Plan SAT preparation");
      await page.getByLabel("Personal test target").fill("2030-06-01");
      await page.getByLabel("Minutes per week").fill("180");
      await page.getByText("Skill work · 45 min",{exact:true}).first().waitFor();
      await page.getByRole("combobox",{name:"Next action",exact:true}).focus();
      await page.keyboard.press("ArrowDown");
      assert.equal(await page.getByRole("combobox",{name:"Next action",exact:true}).inputValue(),"device");
      await page.reload();
      assert.equal(await page.getByLabel("Personal test target").inputValue(),"");
      await page.goto(base+"/tests/english?exam=det");
      await page.getByText("Free readiness practice",{exact:false}).first().waitFor();
      await check();
      if([390,1440].includes(width)){
        for(const [file,route] of [["decide","/tests"],["schedule","/tests/sat"],["english","/tests/english?exam=ielts"]]){
          await page.goto(base+route);
          await page.waitForSelector('body[data-theme="'+(theme==="dark"?"onyx":"light")+'"]');
          await page.evaluate(()=>document.fonts.ready);
          await page.screenshot({path:"test-results/"+file+"-"+width+"-"+theme+".png",fullPage:width===1440});
        }
      }
      console.log(width, theme, checked, errors.slice(0, 4));
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
