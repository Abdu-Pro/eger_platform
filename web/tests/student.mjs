import { chromium } from "playwright-core";

const base = "http://127.0.0.1:3314",
  api = base + "/api/session";
let stage = "launch",
  count = 0,
  browser;
function check(label, value) {
  stage = label;
  if (!value) throw Error();
  console.log("PASS", ++count, label);
}
const post = (page, form, origin = base) =>
  page.request.post(api, { headers: { origin }, form, maxRedirects: 0 });
const click = async (p, name) => {
  stage = name;
  const button = p.getByRole("button", { name, exact: true });
  await Promise.all([p.waitForEvent("load"), button.click()]);
};
const text = (p, label) =>
  p.getByText(label, { exact: false }).first().isVisible();
async function shot(p, name) {
  stage = "check synthetic screenshot " + name;
  await p.evaluate(() => document.fonts.ready);
  const content = await p.locator("body").innerText();
  if (
    /@|eyJ|password|secret|token|[a-z0-9_-]{29,}/i.test(content) ||
    (await p
      .locator(
        "input:not([type=date],[type=hidden]),textarea,iframe,img,canvas",
      )
      .count())
  )
    throw Error();
  await p.screenshot({
    path: "test-results/synthetic/" + name + ".png",
    fullPage: name !== "mobile",
  });
}
try {
  browser = await chromium.launch({ channel: "chrome", env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  const a = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  const b = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
  });
  let unsafe = false;
  for (const p of [a, b]) {
    p.setDefaultTimeout(10000);
    p.on("pageerror", () => {
      unsafe = true;
    });
    p.on("request", (req) => {
      if (new URL(req.url()).origin !== base) unsafe = true;
    });
  }
  await a.goto(base + "/student");
  check("signed out redirected", await text(a, "Sign in to your plan"));
  await shot(a, "entry");
  check("anonymous denied", (await a.request.get(api)).status() === 401);
  check(
    "login CSRF",
    (
      await post(a, { action: "login", student: "a" }, "https://other.invalid")
    ).status() === 403,
  );
  check(
    "no redirect parameter",
    (
      await post(a, {
        action: "login",
        student: "a",
        next: "https://other.invalid",
      })
    ).status() === 400,
  );
  await click(a, "Sign in as Student A");
  check("A empty plan", await text(a, "No applications yet"));
  const ck = (await a.context().cookies()).find((c) => c.name === "eger-test");
  const denyDelete = await a.request.post("http://127.0.0.1:54321/rest/v1/rpc/eger_delete_synthetic_student", {
    headers: { apikey: process.env.EGER_TEST_PUBLIC_KEY, Authorization: "Bearer " + ck.value },
    data: { confirmation: "DELETE TEST ACCOUNT" },
  });
  check("shared fixture cannot delete identity through direct RPC", denyDelete.status() === 403 && (await denyDelete.json()).code === "42501");
  check(
    "HttpOnly strict short cookie",
    ck?.httpOnly &&
      ck.sameSite === "Strict" &&
      ck.expires <= Date.now() / 1000 + 902,
  );
  const response = await a.request.get(api);
  check(
    "verified minimal session",
    response.ok() &&
      JSON.stringify(await response.json()) === '{"authenticated":true}' &&
      response.headers()["cache-control"].includes("no-store"),
  );
  check(
    "private route no-store",
    (await a.request.get(base + "/student"))
      .headers()
      ["cache-control"].includes("no-store"),
  );
  check(
    "no browser credential storage",
    await a.evaluate(
      () =>
        !document.cookie.includes("eger-test") &&
        !localStorage.length &&
        !sessionStorage.length,
    ),
  );
  check(
    "save CSRF",
    (
      await post(
        a,
        { action: "save", college: "northfield" },
        "https://other.invalid",
      )
    ).status() === 403,
  );
  await click(a, "Save Northfield University");
  check("saved application", await text(a, "0 of 6 tasks"));
  const key = process.env.EGER_TEST_PUBLIC_KEY;
  const rest = "http://127.0.0.1:54321/rest/v1/eger_tasks";
  const seeded = await a.request.post(rest, {
    headers: { apikey: key, Authorization: "Bearer " + ck.value },
    data: { college: "northfield", cycle: "Fall 2027", track: "admission", task: "english", done: false },
  });
  check("incomplete task can exist in owned plan", seeded.status() === 201);
  await a.reload();
  await click(a, "Complete Verify English requirements");
  check("completed admission task", await text(a, "1 of 6 tasks"));
  const repeated = await post(a, { action: "complete", college: "northfield", track: "admission", task: "english" });
  check("completion is idempotent", repeated.status() === 303 && repeated.headers().location.endsWith("/student?state=saved"));
  await a.getByLabel("Admission target").fill("2027-01-10");
  await click(a, "Save admission date");
  await a.getByLabel("Funding target").fill("2027-01-04");
  await click(a, "Save funding date");
  await a.reload();
  check(
    "dates after reload",
    (await a.getByLabel("Admission target").inputValue()) === "2027-01-10" &&
      (await a.getByLabel("Funding target").inputValue()) === "2027-01-04",
  );
  await shot(a, "planner");
  await b.goto(base + "/sign-in");
  await click(b, "Sign in as Student B");
  check("B cannot read A", await text(b, "No applications yet"));
  for (const [label, params] of [
    [
      "owner forgery",
      { action: "save", college: "northfield", owner_id: "another" },
    ],
    [
      "invalid calendar date",
      {
        action: "date",
        college: "northfield",
        track: "funding",
        date: "2027-02-30",
      },
    ],
    [
      "wrong checklist",
      {
        action: "complete",
        college: "northfield",
        track: "funding",
        task: "english",
      },
    ],
    ["unknown college", { action: "save", college: "fake" }],
  ]) {
    const r = await post(b, params);
    check(
      label,
      r.status() === 303 &&
        r.headers().location.endsWith("/student?state=failed"),
    );
  }
  await click(b, "Save Northfield University");
  check(
    "B independent progress",
    (await text(b, "0 of 6 tasks")) &&
      (await b.getByLabel("Admission target").inputValue()) === "",
  );
  await click(b, "Complete Verify the funding deadline");
  check("B funding change", await text(b, "1 of 6 tasks"));
  await shot(b, "mobile");
  await click(b, "Reopen Verify the funding deadline");
  check("B reopens task", await text(b, "0 of 6 tasks"));
  await a.reload();
  check("B writes isolated", await text(a, "1 of 6 tasks"));
  const privacy = base + "/api/privacy";
  const privacyPost = (page, form, origin = base) => page.request.post(privacy,{headers:{origin},form,maxRedirects:0});
  const exportA = await privacyPost(a,{action:"export"});
  const exportB = await privacyPost(b,{action:"export"});
  check("export uses private attachment and no-store", exportA.ok() && exportA.headers()["content-disposition"].includes("attachment") && exportA.headers()["cache-control"].includes("no-store"));
  const xa=(await exportA.json()).applications, xb=(await exportB.json()).applications;
  check("A export contains only own personal target", xa.find((r)=>r.college==="northfield").admission_target==="2027-01-10" && xb.find((r)=>r.college==="northfield").admission_target===null);
  check("export rejects forged owner", (await privacyPost(b,{action:"export",owner_id:"someone-else"})).status()===400);
  check("export rejects external origin", (await privacyPost(a,{action:"export"},"https://other.invalid")).status()===403);
  check("remove without confirmation denied", (await privacyPost(b,{action:"remove",college:"northfield",cycle:"Fall 2027"})).status()===400);
  check("shared fixture deletion route denied", (await privacyPost(a,{action:"delete",confirm:"DELETE TEST ACCOUNT",password:"fixture-only"})).status()===403);
  check(
    "logout CSRF",
    (await post(a, { action: "logout" }, "https://other.invalid")).status() ===
      403,
  );
  await click(a, "Sign out");
  check(
    "confirmed logout",
    (await text(a, "Signed out.")) &&
      (await a.request.get(api)).status() === 401,
  );
  await a.goto(base + "/student");
  check("protected route after logout", await text(a, "Sign in to your plan"));
  await click(a, "Sign in as Student A");
  check(
    "persistent after fresh login",
    (await text(a, "1 of 6 tasks")) &&
      (await a.getByLabel("Admission target").inputValue()) === "2027-01-10",
  );
  for (const width of [320, 390, 768, 1440])
    for (const colorScheme of ["dark", "light"]) {
      await a.setViewportSize({ width, height: 900 });
      await a.emulateMedia({ colorScheme });
      check(
        "layout " + width + " " + colorScheme,
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
  await b
    .context()
    .addCookies([
      { name: "eger-test", value: "invalid", url: base, httpOnly: true },
    ]);
  check("invalid cookie", (await b.request.get(api)).status() === 401);
  await b.goto(base + "/student");
  check("invalid identity never loads preview", await text(b, "Sign in again"));
  check("same origin and no browser errors", !unsafe);
  stage = "wait for short test token expiry";
  const fresh = (await a.context().cookies()).find(
    (c) => c.name === "eger-test",
  );
  check("fresh unrevoked token is accepted before expiry", fresh?.value && fresh.value !== ck.value && (await a.request.get(api)).status() === 200);
  const expiry = fresh.expires;
  if (expiry > Date.now() / 1000 + 135) throw Error();
  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(0, expiry * 1000 - Date.now() + 8000)),
  );
  await a
    .context()
    .addCookies([
      { name: "eger-test", value: fresh.value, url: base, httpOnly: true },
    ]);
  check(
    "provider rejects expired access token",
    (await a.request.get(api)).status() === 401,
  );
  console.log("PASS:", count, "isolated application checks");
} catch {
  console.error(
    "Application verification stopped at",
    stage,
    "after",
    count,
    "checks",
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
}
