import { chromium } from "playwright-core";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
const base = "http://127.0.0.1:3314",
  endpoint = base + "/api/staff";
const rest = "http://127.0.0.1:54321/rest/v1";
const fixtures = JSON.parse(process.env.EGER_STAFF_FIXTURES);
const key = process.env.EGER_TEST_PUBLIC_KEY;
let browser,
  stage = "launch",
  passed = 0;
const check = (name, ok) => {
  stage = name;
  if (!ok) throw Error();
  console.log("PASS staff", ++passed, name);
};
const visible = (p, text) =>
  p.getByText(text, { exact: false }).first().isVisible();
async function post(p, form, origin = base) {
  return p.request.post(endpoint, {
    form,
    headers: { origin },
    maxRedirects: 0,
  });
}
async function click(p, name) {
  stage = name;
  await Promise.all([
    p.waitForEvent("load"),
    p.getByRole("button", { name, exact: true }).click(),
  ]);
}
async function token(p) {
  return (await p.context().cookies()).find((c) => c.name === "eger-staff-test")
    ?.value;
}
async function rpc(p, name, body = {}, anonymous = false) {
  const t = await token(p);
  if (!anonymous && !t) throw Error("Expected staff token missing");
  const headers = {
    apikey: key,
    Authorization: "Bearer " + (anonymous ? key : t),
    "Content-Type": "application/json",
  };
  return p.request.post(rest + "/rpc/eger_staff_" + name, {
    headers,
    data: body,
  });
}
async function forbidden(response) {
  return response.status() === 403 && (await response.json()).code === "42501";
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
const specimen = {
  college_id: "qa-editorial",
  intake: "Fall 2027",
  name: "Synthetic Editorial College",
  source_url: "https://qa.invalid/evidence",
  evidence_note: "Fictional evidence sample",
  verified_date: new Date().toISOString().slice(0, 10),
};
try {
  browser = await chromium.launch({
    channel: "chrome",
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
  });
  const guest = await browser.newPage(),
    pages = {};
  await guest.goto(base + "/staff/content");
  check("staff entry links to isolated desk", await guest.getByRole("link", { name: "Open isolated staff desk" }).isVisible());
  await guest.getByRole("link", { name: "Open isolated staff desk" }).click();
  await guest.waitForURL(base + "/staff/workspace");
  check("isolated staff footer is accurate", await visible(guest, "Fictional accounts only in isolated tests"));
  check(
    "guest sees no private records",
    (await visible(guest, "Choose a synthetic staff account")) &&
      !(await visible(guest, "Independent review")),
  );
  check(
    "guest mutation denied",
    (await post(guest, { action: "submit" })).status() === 401,
  );
  check(
    "forged role header denied",
    (
      await guest.request.post(endpoint, {
        headers: { origin: base, "x-role": "publisher" },
        form: { action: "publish" },
      })
    ).status() === 401,
  );
  const anon = await rpc(guest, "queue", {}, true);
  check("anonymous RPC denied", [401, 403].includes(anon.status()) && (await anon.json()).code === "42501");
  await guest.request.post(base + "/api/session", {
    headers: { origin: base },
    form: { action: "login", student: "a" },
    maxRedirects: 0,
  });
  check(
    "student session cannot use staff route",
    (await post(guest, { action: "submit" })).status() === 401,
  );
  const studentCookie = (await guest.context().cookies()).find(
    (c) => c.name === "eger-test",
  );
  await guest
    .context()
    .addCookies([{ ...studentCookie, name: "eger-staff-test" }]);
  check(
    "student token cannot impersonate staff",
    (await post(guest, { action: "submit" })).status() === 401,
  );
  check("student direct RPC cannot submit", await forbidden(await rpc(guest, "submit", specimen)));
  check("student direct RPC sees no staff queue", JSON.stringify(await (await rpc(guest, "queue")).json()) === "[]");
  check("student direct RPC cannot decide", await forbidden(await rpc(guest, "decide", { item: "00000000-0000-4000-8000-000000000001", action: "publish", source_ok: true, cycle_ok: true, note: null })));
  for (const role of ["editor", "reviewer", "publisher"]) {
    const p = (pages[role] = await browser.newPage({
      viewport: { width: 1366, height: 900 },
    }));
    p.setDefaultTimeout(10000);
    await p.goto(base + "/staff/workspace");
    await click(p, "Test " + role);
    check(
      role + " password alone shows MFA gate",
      await visible(p, "Second-factor verification required"),
    );
    check(
      role + " AAL1 cannot read queue",
      JSON.stringify(await (await rpc(p, "queue")).json()) === "[]",
    );
    check(
      role + " AAL1 cannot submit",
      await forbidden(await rpc(p, "submit", specimen)),
    );
    check(
      role + " AAL1 cannot perform review",
      (
        await post(p, {
          action: "approve",
          item: "00000000-0000-4000-8000-000000000001",
          source_ok: "yes",
          cycle_ok: "yes",
          note: "",
        })
      ).status() === 403,
    );
    const c = (await p.context().cookies()).find(
      (c) => c.name === "eger-staff-test",
    );
    check(
      role + " session is HttpOnly Strict",
      c?.httpOnly && c.sameSite === "Strict",
    );
    check(
      role + " cross-origin MFA denied",
      (
        await post(
          p,
          { action: "verify", code: "123456" },
          "https://other.invalid",
        )
      ).status() === 403,
    );
    // Never reuse the enrollment timestep; no secret or code is printed.
    while (Math.floor(Date.now() / 30000) <= fixtures[role].enrolled_step)
      await new Promise((r) => setTimeout(r, 250));
    await p
      .getByRole("textbox", { name: "Authenticator code" })
      .fill(totp(fixtures[role].secret));
    await click(p, "Verify access");
    check(
      role + " authenticates with real TOTP",
      await visible(p, "Verified " + role + " access"),
    );
    check(
      role + " authoritative SQL role",
      (await (await rpc(p, "duty")).json()) === role,
    );
  }
  const e = pages.editor,
    r = pages.reviewer,
    p = pages.publisher;
  await e
    .getByRole("textbox", { name: "College identifier" })
    .fill(specimen.college_id);
  await e.getByRole("textbox", { name: "Display name" }).fill(specimen.name);
  await e
    .getByRole("textbox", { name: "Evidence source" })
    .fill(specimen.source_url);
  await e
    .getByRole("textbox", { name: "Evidence note" })
    .fill(specimen.evidence_note);
  await e.locator('input[name="date"]').fill(specimen.verified_date);
  await e.locator('input[name="admission"]').fill("2027-02-12");
  await e.locator('input[name="admission_url"]').fill("https://qa.invalid/admission");
  await e.locator('input[name="aid"]').fill("2027-02-01");
  await e.locator('input[name="aid_url"]').fill("https://qa.invalid/aid");
  await click(e, "Submit for review");
  check(
    "editor creates immutable fictional draft",
    await visible(e, "Synthetic Editorial College"),
  );
  const rows = await (await rpc(e, "queue")).json();
  const item = rows.find((d) => d.college === specimen.college_id)?.id;
  check("editor sees own draft", Boolean(item));
  await guest.goto(base + "/colleges/meadow");
  check("stale source shown as requiring fresh review", await visible(guest,"Needs fresh review (previous date: 2027-03-12)"));
  await guest.goto(base + "/colleges");
  check("unreviewed draft absent from public directory", !(await visible(guest,specimen.name)));
  const decision = {
    item,
    action: "publish",
    source_ok: true,
    cycle_ok: true,
    note: null,
  };
  check(
    "editor cannot publish directly",
    await forbidden(await rpc(e, "decide", decision)),
  );
  check(
    "publisher cannot publish unreviewed draft",
    await forbidden(await rpc(p, "decide", decision)),
  );
  check(
    "reviewer cannot submit",
    await forbidden(await rpc(r, "submit", { ...specimen, college_id: "qa-forbidden" })),
  );
  await r.reload();
  check(
    "reviewer sees independent draft",
    await visible(r, "Synthetic Editorial College"),
  );
  await click(r, "Approve evidence");
  check("unchecked evidence rejected", await visible(r, "Request denied"));
  await r.locator('select[name="source_ok"]').selectOption("yes");
  await r.locator('select[name="cycle_ok"]').selectOption("yes");
  await click(r, "Approve evidence");
  check(
    "reviewer approves evidence",
    await visible(r, "Editorial action saved"),
  );
  check(
    "reviewer cannot publish directly",
    await forbidden(await rpc(r, "decide", decision)),
  );
  await guest.reload();
  check("approved but unpublished draft absent", !(await visible(guest,specimen.name)));
  await p.reload();
  check(
    "publisher sees reviewed draft",
    await visible(p, "Publish reviewed record"),
  );
  await p.locator('select[name="source_ok"]').selectOption("yes");
  await p.locator('select[name="cycle_ok"]').selectOption("yes");
  await click(p, "Publish reviewed record");
  check(
    "publisher completes independent publication",
    await visible(p, "Editorial action saved"),
  );
  const publicRows = await (
    await guest.request.get(
      rest + "/eger_catalog?college=eq.qa-editorial&select=*",
      { headers: { apikey: key } },
    )
  ).json();
  check(
    "public projection contains no private evidence",
    publicRows.length === 1 &&
      publicRows[0].display_name === specimen.name &&
      !("evidence" in publicRows[0]) &&
      !("author" in publicRows[0]),
  );
  check("both date facts published with distinct sources", publicRows[0].admission_date==="2027-02-12" && publicRows[0].aid_date==="2027-02-01" && publicRows[0].admission_source==="https://qa.invalid/admission" && publicRows[0].aid_source==="https://qa.invalid/aid");
  await guest.goto(base + "/colleges/" + specimen.college_id);
  check("public profile renders published dates without inferred time", await visible(guest,"2027-02-12 (date only; closing time and zone unknown)") && await visible(guest,"2027-02-01 (date only; closing time and zone unknown)"));
  await guest.screenshot({path:"test-results/synthetic/catalog.png",fullPage:true});
  await guest.goto(base + "/colleges");
  await guest.getByRole("checkbox",{name:"Compare "+specimen.name}).check();
  await guest.getByRole("checkbox",{name:"Compare Northfield University"}).check();
  await guest.getByRole("link",{name:"Compare two",exact:false}).first().click();
  await guest.waitForURL(base+"/compare");
  check("public comparison includes the new reviewed dates", await visible(guest,"2027-02-12") && await visible(guest,"2027-01-15"));
  await guest.goto(base + "/student");
  check("stale college is not offered for a new save", !(await guest.getByRole("button",{name:"Save Meadow Institute",exact:true}).count()));
  const currentStudent=(await guest.context().cookies()).find(c=>c.name==="eger-test")?.value;
  check("student still signed in for stale direct API test",Boolean(currentStudent));
  const staleSave=await guest.request.post(rest+"/eger_applications",{headers:{apikey:key,Authorization:"Bearer "+currentStudent},data:{college:"meadow",cycle:"Fall 2027"}});
  check("stale college direct save denied by RLS",await forbidden(staleSave));

  check("newly published record available to student", await guest.getByRole("button",{name:"Save "+specimen.name,exact:true}).isVisible());
  await click(guest,"Save "+specimen.name);
  check("student reads same published dates", await visible(guest,"2027-02-12") && await visible(guest,"2027-02-01"));
  const duplicate = await rpc(p, "decide", decision);
  check("cannot publish twice", duplicate.status() === 409 && (await duplicate.json()).code === "23505");
  check(
    "staff page renders safe synthetic queue",
    (await p.locator("body").innerText()).includes(
      "Synthetic Editorial College",
    ) && !(await p.locator("body").innerText()).includes("@example.invalid"),
  );
  await p.screenshot({
    path: "test-results/synthetic/staff.png",
    fullPage: true,
  });
  // Prepare a different reviewed record that would otherwise be publishable.
  const second = { ...specimen, college_id: "qa-revocation", name: "Synthetic Revocation College" };
  const newDraft = await rpc(e, "submit", second);
  check("second draft exists for revocation proof", newDraft.ok());
  const secondId = await newDraft.json();
  const approval = await rpc(r, "decide", { ...decision, item: secondId, action: "approve" });
  check("second draft was independently approved", approval.ok());
  const before = await token(p);
  check("publisher token is current before revocation", before && (await (await rpc(p, "duty")).json()) === "publisher");
  // Execute only a fixed, validated role removal in the disposable local DB.
  const id = fixtures.publisher.id;
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error();
  execFileSync(
    process.env.EGER_TEST_CLI,
    ["db", "query", "delete from eger_private.staff where actor='" + id + "'"],
    { stdio: "ignore" },
  );
  check(
    "role revocation invalidates same AAL2 token",
    (await token(p)) === before && (await (await rpc(p, "duty")).json()) === null,
  );
  check(
    "revoked staff sees no queue",
    JSON.stringify(await (await rpc(p, "queue")).json()) === "[]",
  );
  check(
    "revoked staff cannot publish",
    await forbidden(await rpc(p, "decide", { ...decision, item: secondId })),
  );
  const unpublished = await guest.request.get(rest + "/eger_catalog?college=eq.qa-revocation&select=college", { headers: { apikey: key } });
  check("revoked publisher created no catalog row", unpublished.ok() && JSON.stringify(await unpublished.json()) === "[]");
  await p.reload();
  check(
    "revoked staff UI denies queue",
    !(await visible(p, "Independent review")),
  );
  await click(r, "Sign out");
  check("sign-out clears staff cookie", !(await token(r)) && await visible(r, "Signed out."));
  const badLogout = await post(r, { action: "logout" });
  check("unconfirmed staff logout is reported", badLogout.status() === 303 && badLogout.headers().location.endsWith("?state=unconfirmed"));
  console.log("PASS: " + passed + " real staff browser and RPC checks");
} catch {
  console.error("Staff checks failed at: " + stage);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
