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
  // Independent live session held across account deletion. No secrets printed.
  const privacy=base+"/api/privacy", rest="http://127.0.0.1:54321/rest/v1";
  const key=process.env.EGER_TEST_PUBLIC_KEY;
  const held=await provider("password",{email:address,password:third});
  check("privacy independent session",held.status===200 && !!held.data.access_token && !!held.data.refresh_token);
  const apiHeaders={apikey:key,Authorization:"Bearer "+held.data.access_token};
  const older=await p.request.post(rest+"/eger_applications",{headers:apiHeaders,data:{college:"harbor",cycle:"Fall 2026",admission_target:"2026-01-12"}});
  check("older cycle saved to same student",older.status()===201);
  const task=await p.request.post(rest+"/eger_tasks",{headers:apiHeaders,data:{college:"harbor",cycle:"Fall 2026",track:"admission",task:"english",done:true}});
  check("older cycle task saved",task.status()===201);
  const submitPrivacy=(form,origin=base)=>p.request.post(privacy,{headers:{origin},form,maxRedirects:0});
  await go("/student/privacy");
  check("privacy settings available",await has("Privacy & data"));
  check("privacy page no-store",(await p.request.get(base+"/student/privacy")).headers()["cache-control"].includes("no-store"));
  const exam=await p.request.post(base+"/api/exams",{headers:{origin:base},form:{exam:"ielts",target:"",minutes:"60",step:"device",due:"2027-01-04",done:"no"},maxRedirects:0});
  check("C owns an exam plan before deletion",exam.headers().location?.endsWith("state=saved"));
  const downloaded=await submitPrivacy({action:"export"});
  const records=(await downloaded.json()).applications;
  check("C export includes only own IELTS plan",(await downloaded.json()).exam_plans.map(x=>x.exam).join()==="ielts");
  check("export includes older and current cycles",downloaded.ok() && records.some(r=>r.cycle==="Fall 2026"&&r.tasks.some(t=>t.task==="english"&&t.done)) && records.some(r=>r.cycle==="Fall 2027"&&r.college==="harbor"));
  check("export does not include another student or credentials",records.length===2 && records.every(r=>r.college==="harbor" && !("owner_id" in r)));
  const privacyText=await p.locator("body").innerText();
  check("privacy screenshot contains no private values",!/@|eyJ|[a-z0-9_-]{28,}/i.test(privacyText) && await p.locator("input[type=password]").evaluateAll(nodes=>nodes.every(n=>!n.value)));
  await p.screenshot({path:"test-results/synthetic/privacy.png"});
  const oldRow=p.locator("details").filter({has:p.getByText("harbor · Fall 2026",{exact:true})});
  await oldRow.locator("summary").click();
  const confirmationBox=oldRow.getByLabel("I understand this removes the saved dates and checklist.");
  check("checkbox confirmation required",await confirmationBox.isVisible());
  await confirmationBox.check();
  await click("Remove harbor Fall 2026");
  check("individual application removal confirmed",await has("Application removal processed"));
  const afterRemoval=(await (await submitPrivacy({action:"export"})).json()).applications;
  check("only selected cycle removed",afterRemoval.length===1 && afterRemoval[0].cycle==="Fall 2027");
  const oldTasks=await p.request.get(rest+"/eger_tasks?college=eq.harbor&cycle=eq.Fall%202026&select=task",{headers:apiHeaders});
  check("removed cycle checklist cascades",oldTasks.ok() && JSON.stringify(await oldTasks.json())==="[]");
  check("deletion cross-origin denied",(await submitPrivacy({action:"delete",confirm:"DELETE TEST ACCOUNT",password:third},"https://other.invalid")).status()===403);
  check("deletion confirmation required",(await submitPrivacy({action:"delete",confirm:"wrong",password:third})).status()===400);
  const bad=await submitPrivacy({action:"delete",confirm:"DELETE TEST ACCOUNT",password:make()});
  check("wrong password cannot delete account",bad.status()===303 && bad.headers().location.endsWith("state=failed"));
  check("account survived failed deletion",(await p.request.get(base+"/api/session")).status()===200);
  // A fresh session in the provider is needed for the stale-JWT post-delete proof.
  const revokedCandidate=await provider("password",{email:address,password:third});
  const revokedHeaders={apikey:key,Authorization:"Bearer "+revokedCandidate.data.access_token};
  const signedOut=await p.request.post("http://127.0.0.1:54321/auth/v1/logout?scope=local",{headers:revokedHeaders});
  const deniedRevoked=await p.request.post(rest+"/rpc/eger_delete_synthetic_student",{headers:revokedHeaders,data:{confirmation:"DELETE TEST ACCOUNT"}});
  check("revoked session cannot delete even with unexpired JWT",signedOut.ok()&&[401,403].includes(deniedRevoked.status()));
  const finalHeld=await provider("password",{email:address,password:third});
  check("fresh session before deletion",finalHeld.status===200 && !!finalHeld.data.refresh_token);
  await p.getByText("Review account deletion",{exact:true}).click();
  await p.getByLabel("Current test password").fill(third);
  await p.getByLabel("Type DELETE TEST ACCOUNT").fill("DELETE TEST ACCOUNT");
  await click("Delete test account permanently");
  check("confirmed deletion clears browser session",await has("Test account deleted")&&(await p.request.get(base+"/api/session")).status()===401);
  const stale={apikey:key,Authorization:"Bearer "+finalHeld.data.access_token};
  const expires=JSON.parse(Buffer.from(finalHeld.data.access_token.split(".")[1],"base64url")).exp;
  check("held JWT is still within original lifetime after deletion",expires > Date.now()/1000);
  const freshDenied=await provider("refresh_token",{refresh_token:finalHeld.data.refresh_token});
  check("deleted account refresh token rejected",[400,401,403].includes(freshDenied.status)&&!freshDenied.data.access_token);
  const oldRead=await p.request.get(rest+"/eger_applications?select=college",{headers:stale});
  check("old token cannot read deleted plans",oldRead.status()===401||oldRead.status()===403||(oldRead.ok()&&JSON.stringify(await oldRead.json())==="[]"));
  const oldWrite=await p.request.post(rest+"/eger_applications",{headers:stale,data:{college:"harbor",cycle:"Fall 2027"}});
  check("old token cannot recreate plan",[401,403].includes(oldWrite.status())||(oldWrite.status()===409&&(await oldWrite.json()).code==="23503"));
  const repeatDelete=await p.request.post(rest+"/rpc/eger_delete_synthetic_student",{headers:stale,data:{confirmation:"DELETE TEST ACCOUNT"}});
  check("repeat deletion denied",[401,403].includes(repeatDelete.status()));
  const noLogin=await provider("password",{email:address,password:third});
  check("deleted identity cannot sign in",[400,401,403].includes(noLogin.status)&&!noLogin.data.access_token);
  await p.goto(base+"/student/privacy");
  check("deleted account cannot open private route",await has("Sign in to your plan"));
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
