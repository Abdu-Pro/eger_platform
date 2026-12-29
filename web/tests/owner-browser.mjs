import { chromium } from "playwright-core";
import { handle } from "../staging/functions/gate.mjs";
const origin = "https://synthetic-stage.netlify.app";
const live =
  process.env.GITHUB_ACTIONS === "true" && process.argv[2] === "--loopback";
if (process.argv[2] && !live) throw Error("CI only");
const fixture = live
  ? JSON.parse(process.env.EGER_STAGE_TEST)
  : {
      id: "11111111-1111-4111-8111-111111111111",
      factor: "22222222-2222-4222-8222-222222222222",
      email: "eger-browser@example.invalid",
      password: "synthetic-example-only",
      code: "123456",
    };
const env = {
  STAGE_MODE: "owner-rehearsal",
  CONTEXT: "production",
  STAGE_ORIGIN: origin,
  STAGE_UID: fixture.id,
  STAGE_FACTOR: fixture.factor,
  STAGE_REF: "z".repeat(20),
  STAGE_KEY: "sb_publishable_" + "x".repeat(27),
  STAGE_EMAIL: fixture.email,
};
let valid = true,
  step = "setup";
async function send(url, opts) {
  const { pathname: path, search } = new URL(url);
  if (live) {
    opts.headers.apikey = fixture.key;
    return fetch("http://127.0.0.1:54321" + path + search, opts);
  }
  if (path.endsWith("/token"))
    return Response.json({
      user: { id: fixture.id },
      access_token: "first.test.token",
    });
  if (path.endsWith("/challenge")) return Response.json({ id: fixture.id });
  if (path.endsWith("/verify"))
    return Response.json({ access_token: "second.test.token" });
  if (path.endsWith("/logout")) {
    valid = false;
    return new Response(null, { status: 204 });
  }
  if (path.endsWith("/user"))
    return Response.json({
      id: fixture.id,
      email: fixture.email,
      email_confirmed_at: "confirmed",
      is_anonymous: false,
      factors: [
        { id: fixture.factor, status: "verified", factor_type: "totp" },
      ],
    });
  return Response.json(valid);
}
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND"],
});
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  await ctx.route("**/*", async (route) => {
    const r = route.request();
    if (new URL(r.url()).origin !== origin) return route.abort();
    const headers = await r.allHeaders();
    // Browser interception precedes transport's Host and length headers.
    headers.host = new URL(r.url()).host;
    if (r.method() === "POST")
      headers["content-length"] = String(r.postDataBuffer()?.length ?? 0);
    // Chromium adds Fetch Metadata after interception. Require the browser's real Origin first.
    if (headers.origin === origin && headers.referer?.startsWith(origin + "/"))
      headers["sec-fetch-site"] ??= "same-origin";
    const req = new Request(r.url(), {
      method: r.method(),
      headers,
      body: r.postDataBuffer(),
    });
    const res = await handle(req, env, send);
    if (!live)
      console.log(
        "Synthetic route",
        r.method(),
        new URL(r.url()).pathname,
        res.status,
      );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: await res.text(),
    });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  step = "sign-in form";
  await page.goto(origin + "/login");
  await page.getByLabel("Staging password").fill(fixture.password);
  await page.getByLabel("Authenticator code").fill(fixture.code);
  step = "MFA and session";
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Northfield University").waitFor();
  const [saved] = await ctx.cookies();
  if (!saved?.secure || !saved.httpOnly || saved.sameSite !== "Strict")
    throw Error();
  step = "reload and styles";
  await page.reload();
  await page.getByText("Northfield University").waitFor();
  if (
    !(await page.evaluate(
      () =>
        document.styleSheets[0]?.cssRules.length > 0 &&
        document.documentElement.scrollWidth <= innerWidth,
    ))
  )
    throw Error();
  step = "logout";
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Staging password").waitFor();
  if ((await ctx.cookies()).length) throw Error();
  step = "revocation";
  const replay = await handle(
    new Request(origin + "/api/sample", {
      headers: {
        host: new URL(origin).host,
        cookie: saved.name + "=" + saved.value,
      },
    }),
    env,
    send,
  );
  if (replay.status !== 403) throw Error();
  console.log(
    "PASS: protected owner browser journey, reload, sign-out and replay denial",
    live ? "loopback provider" : "simulated provider",
  );
} catch {
  console.error("Owner rehearsal failed at " + step);
  process.exitCode = 1;
} finally {
  await browser.close();
}
