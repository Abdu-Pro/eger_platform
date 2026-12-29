// The real ref never enters this harness. Substitute only the pin in memory.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { createHash, createHmac } from "node:crypto";
import { once } from "node:events";
import { serve as pinned } from "../scripts/enroll-owner.mjs";
import assert from "node:assert/strict";
const ref = "z".repeat(20);
assert.throws(() => pinned(ref), /Wrong staging project/);
const src = readFileSync(
  new URL("../scripts/enroll-owner.mjs", import.meta.url),
  "utf8",
).replace(/[a-f0-9]{64}/, createHash("sha256").update(ref).digest("hex"));
const { serve } = await import(
  "data:text/javascript;base64," + Buffer.from(src).toString("base64")
);
const live = process.argv[2] === "--loopback";
if (live && process.env.GITHUB_ACTIONS !== "true")
  throw Error("Disposable CI only");
const id = "11111111-1111-4111-8111-111111111111",
  factor = "22222222-2222-4222-8222-222222222222";
const fixture = live
  ? JSON.parse(process.env.EGER_ENROLL_TEST)
  : { uid: id, password: "test-only-synthetic" };
const user = {
  id,
  is_anonymous: false,
  email: "eger-owner@example.invalid",
  email_confirmed_at: "confirmed",
};
const provider = "https://" + ref + ".supabase.co";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
});
let step = "setup";
async function run(mode) {
  const server = serve(ref);
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  let code = "123456",
    enrolled = false,
    confirmed = false,
    logout = false,
    rpc = false,
    unexpected = false;
  let contacted = false;
  const cors = {
    "access-control-allow-origin": base,
    "access-control-allow-methods": "GET,POST",
    "access-control-allow-headers": "authorization,apikey,content-type",
  };
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === base && req.method() === "GET" && url.pathname === "/")
      return route.continue();
    if (url.origin !== provider) {
      unexpected = true;
      return route.abort();
    }
    contacted = true;
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    if (mode === "offline") return route.abort();
    if (mode === "http")
      return route.fulfill({
        status: 401,
        headers: cors,
        json: { message: "unsafe provider body" },
      });
    const path = url.pathname;
    let data;
    try {
      if (live) {
        const h = await req.allHeaders();
        const res = await fetch("http://127.0.0.1:54321" + path + url.search, {
          method: req.method(),
          redirect: "error",
          headers: {
            apikey: fixture.key,
            "content-type": "application/json",
            ...(h.authorization ? { authorization: h.authorization } : {}),
          },
          body: req.postData() ?? undefined,
        });
        if (!res.ok)
          return route.fulfill({ status: res.status, headers: cors, body: "" });
        data = path.endsWith("/logout") ? {} : await res.json();
        if (path.endsWith("/factors")) code = totp(data.totp.secret);
      } else if (path.endsWith("/token"))
        data = { access_token: "test.token.first", user };
      else if (path.endsWith("/user"))
        data = {
          ...user,
          factors:
            confirmed || mode === "existing"
              ? [{ id: factor, status: "verified", factor_type: "totp" }]
              : [],
        };
      else if (path.endsWith("/factors"))
        data = {
          id: factor,
          totp: {
            qr_code:
              '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>',
          },
        };
      else if (path.endsWith("/challenge")) data = { id };
      else if (path.endsWith("/verify"))
        data = { access_token: "test.token.second" };
      else if (path.endsWith("/eger_stage_active")) data = mode !== "denied";
      else if (path.endsWith("/logout")) data = {};
      else {
        unexpected = true;
        return route.abort();
      }
      if (path.endsWith("/factors")) enrolled = true;
      if (path.endsWith("/verify")) confirmed = true;
      if (path.endsWith("/logout")) logout = true;
      if (path.endsWith("/eger_stage_active")) rpc = data === true;
      return route.fulfill({ headers: cors, json: data });
    } catch {
      return route.abort();
    }
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  try {
    step = "listener";
    if ((await fetch(base + "/", { method: "POST" })).status !== 403)
      throw Error();
    if (
      (
        await fetch(base + "/", {
          headers: {
            "sec-fetch-site": "cross-site",
            "sec-fetch-dest": "document",
          },
        })
      ).status !== 403
    )
      throw Error();
    const doc = await page.goto(base + "/");
    if (
      doc.status() !== 200 ||
      server.listening ||
      doc.headers()["cache-control"] !== "no-store"
    )
      throw Error();
    step = "input";
    if (!live && mode === "success") {
      for (const [field, bad, reason] of [
        ["key", "redacted", /complete publishable key/],
        ["uid", "bad", /fixture user UUID/],
        ["pw", "short", /16 to 128 characters/],
        ["pw", "p".repeat(129), /16 to 128 characters/],
      ]) {
        await page.locator("#key").fill("sb_publishable_" + "x".repeat(26));
        await page.locator("#uid").fill(id);
        await page.locator("#pw").fill(fixture.password);
        await page.locator("#" + field).fill(bad);
        await page.locator("#start").click();
        const msg = await page.locator("#status").innerText();
        if (
          contacted ||
          !reason.test(msg) ||
          !msg.includes("No request sent") ||
          msg.includes(bad) ||
          (await page.evaluate(() =>
            Array.from(document.querySelectorAll("input")).some((x) => x.value),
          ))
        )
          throw Error();
      }
    }
    await page.locator("#key").fill("sb_publishable_" + "x".repeat(26));
    await page.locator("#uid").fill(mode === "wrong" ? factor : fixture.uid);
    await page.locator("#pw").fill(fixture.password);
    await page.locator("#start").click();
    if (mode === "offline" || mode === "http") {
      await page.getByText(/Enrollment stopped/).waitFor();
      const msg = await page.locator("#status").innerText();
      if (
        !contacted ||
        !msg.includes("Sign-in.") ||
        !msg.includes(mode === "http" ? "HTTP 401" : "Network or browser") ||
        msg.includes("unsafe provider body") ||
        msg.includes(fixture.password) ||
        enrolled ||
        logout
      )
        throw Error();
    } else if (mode === "wrong" || mode === "existing") {
      await page.getByText(/Enrollment stopped/).waitFor();
      if (enrolled) throw Error();
    } else {
      step = "scan";
      await page.locator("#code").waitFor();
      if (
        !enrolled ||
        !(await page.locator("#qr").evaluate((img) => img.naturalWidth > 0))
      )
        throw Error();
      step = "confirmation";
      await page.locator("#code").fill(code);
      await page.locator("#confirm").click();
      await page
        .getByText(
          mode === "denied"
            ? /RPC|gateway|Enrollment stopped/
            : /Verified\. Set STAGE_FACTOR/,
        )
        .waitFor();
      if (!confirmed || rpc !== (mode !== "denied")) throw Error();
    }
    step = "cleanup";
    if (
      (!logout && !["offline", "http"].includes(mode)) ||
      unexpected ||
      (await ctx.cookies()).length ||
      (await page.evaluate(
        () =>
          localStorage.length ||
          sessionStorage.length ||
          document.querySelector("#qr").hasAttribute("src") ||
          Array.from(document.querySelectorAll("input")).some((x) => x.value),
      ))
    )
      throw Error();
    console.log(
      "PASS: private enrollment",
      mode,
      live ? "loopback provider" : "simulated",
    );
  } finally {
    server.close();
    await ctx.close();
  }
}
try {
  for (const mode of live
    ? ["success"]
    : ["wrong", "existing", "denied", "offline", "http", "success"])
    await run(mode);
} catch {
  console.error("Private enrollment check failed at " + step);
  process.exitCode = 1;
} finally {
  await browser.close();
}
function totp(secret) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0,
    value = 0;
  const bytes = [];
  for (const ch of secret.toUpperCase().replace(/=+$/, "")) {
    value = (value << 5) | chars.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", Buffer.from(bytes)).update(b).digest();
  const code = (h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000;
  return String(code).padStart(6, "0");
}
