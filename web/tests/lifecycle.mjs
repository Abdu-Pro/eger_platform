import { chromium } from "playwright-core";
import { randomBytes } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
const base = "http://127.0.0.1:3314",
  endpoint = base + "/api/account",
  mail = "http://127.0.0.1:54324/api/v1";
const make = () => randomBytes(24).toString("hex") + "Q!";
const first = make(),
  second = make(),
  third = make();
const address = "eger-qa-c-" + process.env.EGER_TEST_RUN + "@example.invalid";
let count = 0,
  stage = "start",
  browser;
const check = (label, ok) => {
  stage = label;
  if (!ok) throw Error();
  console.log("LIFECYCLE", ++count, label);
};
async function inbox(kind, except = "") {
  stage = "read test inbox";
  const get = async (path) =>
    (
      await fetch(mail + path, {
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      })
    ).json();
  for (let i = 0; i < 32; i++) {
    const { messages } = await get("/messages");
    for (const msg of messages) {
      if (!msg.To.some((x) => x.Address === address)) continue;
      const { HTML } = await get("/message/" + encodeURIComponent(msg.ID));
      const value = HTML.match(/href="([^"]+)"/)?.[1];
      if (
        value?.startsWith(base + "/account#" + kind + "=") &&
        value !== except
      )
        return value;
    }
    await pause(250);
  }
  throw Error();
}
async function provider(grant, body) {
  const response = await fetch(
    "http://127.0.0.1:54321/auth/v1/token?grant_type=" + grant,
    {
      method: "POST",
      headers: {
        apikey: process.env.EGER_TEST_PUBLIC_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "error",
    },
  );
  return { status: response.status, data: await response.json() };
}
try {
  browser = await chromium.launch({
    channel: "chrome",
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
  });
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
  });
  p.setDefaultTimeout(9000);
  let leak = false;
  p.on("request", (r) => {
    const u = new URL(r.url());
    if (
      u.origin !== base ||
      u.hash ||
      u.search.includes("proof") ||
      u.search.includes("password")
    )
      leak = true;
  });
  const send = (form, origin = base) =>
    p.request.post(endpoint, { form, headers: { origin }, maxRedirects: 0 });
  const has = async (t) => p.getByText(t, { exact: false }).first().isVisible();
  const click = async (name) => {
    stage = name;
    await Promise.all([
      p.waitForEvent("load"),
      p.getByRole("button", { name, exact: true }).click(),
    ]);
  };
  const go = async (path) => {
    await p.goto(base + path);
  };
  const signin = async (value) => {
    await go("/account");
    await p.getByLabel("Test password", { exact: true }).fill(value);
    await click("Sign in as Student C");
  };
  const open = async (link, name) => {
    await p.goto(link);
    await p.getByRole("button", { name, exact: true }).waitFor();
    check("fragment removed", p.url() === base + "/account");
  };
  const reset = async (link) => {
    await open(link, "Reset test password");
    await p.getByLabel("New test password").fill(third);
    await click("Reset test password");
  };
  const request = async () => {
    await go("/account");
    await click("Request recovery link");
    check("generic mail response", await has("If a message is available"));
  };
  check(
    "reject external origin",
    (await send({ action: "request" }, "https://other.invalid")).status() ===
      403,
  );
  check(
    "reject caller-supplied address",
    (await send({ action: "request", email: "untrusted" })).status() === 400,
  );
  check(
    "reject callback override",
    (await send({ action: "request", redirect: "/student" })).status() === 400,
  );
  check(
    "no unverified change",
    (
      await send({ action: "change", current: first, password: second })
    ).status() === 403,
  );
  await request();
  await go("/account");
  await p.getByLabel("New test password").fill(first);
  await click("Create Student C");
  check("confirmation pending", await has("If a message is available"));
  await signin(first);
  check("unconfirmed denied", await has("Could not verify"));
  const confirmation = await inbox("confirm");
  await open(confirmation, "Confirm account");
  await click("Confirm account");
  check("confirmed", await has("Account confirmed"));
  await open(confirmation, "Confirm account");
  await click("Confirm account");
  check("confirmation replay denied", await has("This link is invalid"));
  await signin(make());
  check("wrong credential denied", await has("Could not verify"));
  await signin(first);
  check("confirmed sign in", await has("No applications yet"));
  await click("Save Harbor College");
  check("saved before changes", await has("Changes saved"));
  await go("/account");
  const change = async (value) => {
    await p.getByLabel("Current test password").fill(value);
    await p.getByLabel("New test password").fill(second);
    await click("Change test password");
  };
  await change(make());
  check("wrong current credential denied", await has("Could not verify"));
  await change(first);
  check("reauthenticated change", await has("Password updated"));
  check(
    "cookie cleared",
    (await p.request.get(base + "/api/session")).status() === 401,
  );
  await signin(first);
  check("previous credential denied", await has("Could not verify"));
  await signin(second);
  check(
    "saved plan after change",
    (await has("Harbor College")) && !(await has("No applications yet")),
  );
  await click("Sign out");
  const prior = await provider("password", {
    email: address,
    password: second,
  });
  check("independent prior session", !!prior.data.refresh_token);
  await request();
  const expired = await inbox("reset");
  await reset(base + "/account#reset=" + "0".repeat(64));
  check("invalid recovery denied", await has("This link is invalid"));
  stage = "wait for real expiry";
  await pause(67000);
  await reset(expired);
  check("expired recovery denied", await has("This link is invalid"));
  await request();
  const fresh = await inbox("reset", expired);
  await reset(fresh);
  check("recovery completed", await has("Password updated"));
  const body = await p.locator("body").innerText();
  check(
    "safe confirmation screen",
    !leak &&
      p.url() === base + "/account?state=updated" &&
      !/@|[a-z0-9_-]{28,}/i.test(body) &&
      !(await p.locator("input,textarea,iframe,img,canvas").count()),
  );
  await p.screenshot({ path: "test-results/synthetic/lifecycle.png" });
  const revoked = await provider("refresh_token", {
    refresh_token: prior.data.refresh_token,
  });
  check(
    "previous refresh revoked",
    [400, 401, 403].includes(revoked.status) && !revoked.data.access_token,
  );
  await reset(fresh);
  check("recovery replay denied", await has("This link is invalid"));
  await signin(second);
  check("old credential after reset denied", await has("Could not verify"));
  await signin(third);
  check(
    "saved after recovery",
    (await has("Harbor College")) && !(await has("No applications yet")),
  );
  await click("Sign out");
  for (let i = 0; i < 4; i++)
    await send({ action: "signin", password: "short" });
  const limit = await send({ action: "signin", password: "short" });
  check(
    "test process limit",
    limit.headers().location?.endsWith("state=limit"),
  );
  console.log("PASS:", count, "account lifecycle checks");
} catch {
  console.error("Lifecycle stopped at", stage, "after", count);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
