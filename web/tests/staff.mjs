import { pilotFixture } from "./pilot-fixture.mjs";
import { chromium } from "playwright-core";
import { createHmac } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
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
      JSON.stringify(await (await rpc(p, "queue")).json()) === "[]" && JSON.stringify(await (await rpc(p,"pilot_queue")).json()) === "[]",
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
  const relative=pilotFixture(), conflicted=pilotFixture("conflict",2), override=pilotFixture("override",3);
  check("pilot anonymous queue RPC denied", [401,403].includes((await rpc(guest,"pilot_queue",{},true)).status()));
  check("pilot student cannot read staging queue",JSON.stringify(await (await rpc(guest,"pilot_queue")).json())==="[]");
  check("pilot student cannot submit",await forbidden(await rpc(guest,"pilot_submit",relative)));
  check("pilot reviewer cannot submit",await forbidden(await rpc(r,"pilot_submit",relative)));
  check("pilot publisher cannot submit",await forbidden(await rpc(p,"pilot_submit",relative)));
  const forged=structuredClone(relative);forged.source_claims[0].sources=["https://qa.invalid.attacker.com/aid"];
  const invalid=await rpc(e,"pilot_submit",forged);
  check("pilot host confusion rejected by database",invalid.status()===400 && (await invalid.json()).code==="23514");
  for(const f of [relative,conflicted,override]) check("pilot editor stages fictional revision "+f.revision_number,(await rpc(e,"pilot_submit",f)).ok());
  const pile=await (await rpc(r,"pilot_queue")).json();
  check("pilot reviewer sees three private revisions",pile.length===3 && pile.filter(d=>d.latest).length===1);
  check("pilot cannot be published by legacy publisher",await forbidden(await rpc(p,"decide",{item:pile[0].id,action:"publish",source_ok:true,cycle_ok:true,note:null})));
  await r.reload();
  check("pilot reviewer sees applicant-local deadline",await visible(r,"2027-01-05 23:59 applicant local time"));
  check("pilot reviewer sees relative deadline",await visible(r,"Within 7 days of admission offer"));
  check("pilot reviewer sees conflict without fixed deadline",await visible(r,"Conflicting source instructions"));
  check("pilot reviewer sees superseding deadline",await visible(r,"Superseding date 2027-02-01"));
  check("pilot reviewer sees historical cost year",await visible(r,"Historical 2026-27"));
  const pilotPanel=r.locator("section").filter({has:r.getByRole("heading",{name:"Private pilot source drafts",exact:true})});
  check("pilot screenshot contains only controlled fixture revisions and no credential patterns", pile.every(d=>d.college==="qa-pilot" && d.display_name.startsWith("Synthetic Pilot Evidence ")) && !(await pilotPanel.innerText()).match(/@|eyJ|password|secret|token/i));
  const summary = await pilotPanel.innerText();
  check("historical costs render with a readable separator", summary.includes("Historical 2026-27 \u2014 USD 24000") && !summary.includes("\u00e2\u20ac\u201d"));
  check("reviewer sees independent review gate and source horizon", summary.includes("Pending independent review") && summary.includes("Recheck by"));
  check("reviewer sees conflict and historical figures separated", summary.includes("aid conflict") && summary.includes("Prior-year costs only") && summary.includes("noncurrent revision"));
  await pilotPanel.screenshot({path:"test-results/synthetic/pilot.png"});
  const absent=await guest.request.get(rest+"/eger_catalog?college=eq.qa-pilot&select=college",{headers:{apikey:key}});
  check("pilot has no public catalog projection",absent.ok() && JSON.stringify(await absent.json())==="[]");
  // v0.12: test the actual provider-backed editor, reviewer and publisher
  // journeys, including concurrent replay and the full untouched public catalog.
  const entirePublic=async()=>JSON.stringify(await (await guest.request.get(rest+"/eger_catalog?select=*&order=college.asc,cycle.asc",{headers:{apikey:key}})).json());
  const publicBefore=await entirePublic();
  const claimChecks=d=>Object.fromEntries(d.claims.map(c=>[c.key,{kind:c.kind,verdict:["unknown","conflict"].includes(c.kind)?"unresolved":"supported_as_stated"}]));
  const reviewBody=(d,action="approve")=>({item:d.id,decision:action,claim_checks:action==="approve"?claimChecks(d):{},cycle_ok:action==="approve",note:"Fictional independent review"});
  const rehearsalBody=d=>({item:d.id,confirmation:"PRIVATE QA ONLY",note:"Fictional independent rehearsal"});
  const newest=async()=>(await (await rpc(r,"pilot_queue")).json()).find(d=>d.college==="qa-pilot"&&d.latest);
  const latest3=await newest();
  check("legacy pilot identity denied before any public projection", (await rpc(e,"submit",{...specimen,college_id:"qa-pilot"})).status()===400);
  check("student pilot decision denied",await forbidden(await rpc(guest,"pilot_review",reviewBody(latest3))));
  check("publisher pilot review denied",await forbidden(await rpc(p,"pilot_review",reviewBody(latest3))));
  check("reviewer promotion without approval denied",await forbidden(await rpc(r,"pilot_rehearse",rehearsalBody(latest3))));
  check("older pilot revision cannot be reviewed",(await rpc(r,"pilot_review",reviewBody(pile[0]))).status()===409);
  check("incomplete pilot claim attestation denied",(await rpc(r,"pilot_review",{...reviewBody(latest3),claim_checks:{}})).status()===400);
  check("cross-origin pilot review denied",(await post(r,{action:"pilot_return",item:latest3.id,note:"Return from cross origin"},"https://other.invalid")).status()===403);
  const approvalForm=pilotPanel.locator("form").filter({has:r.getByRole("button",{name:"Approve synthetic draft privately",exact:true})});
  for(const box of await approvalForm.locator('input[name^="claim_"]').all()) await box.check();
  await approvalForm.locator('input[name="cycle_ok"]').check();
  await approvalForm.locator('textarea[name="note"]').fill("Review all exact synthetic claim semantics");
  await click(r,"Approve synthetic draft privately");
  check("reviewer approves exact latest fixture through staff interface",await visible(r,"Editorial action saved") && (await newest()).state==="approve");
  const races=await Promise.all([rpc(p,"pilot_rehearse",rehearsalBody(latest3)),rpc(p,"pilot_rehearse",rehearsalBody(latest3))]);
  check("concurrent promotion rehearsal creates exactly one private receipt",races.filter(a=>a.ok()).length===1 && races.filter(a=>a.status()===409).length===1 && (await newest()).state==="rehearsed");
  check("new revision supersedes private rehearsal", (await rpc(e,"pilot_submit",pilotFixture("relative_offer",4))).ok());
  const latest4=await newest();
  check("superseded reviewed revision cannot be rehearsed again",(await rpc(p,"pilot_rehearse",rehearsalBody(latest3))).status()===409);
  await r.reload();
  const returnForm=pilotPanel.locator("form").filter({has:r.getByRole("button",{name:"Return synthetic draft for correction",exact:true})});
  await returnForm.locator('textarea[name="note"]').fill("Check the synthetic relative deadline");
  await click(r,"Return synthetic draft for correction");
  check("reviewer returns incorrect evidence through staff interface",(await newest()).state==="return");
  check("returned pilot draft cannot be rehearsed",await forbidden(await rpc(p,"pilot_rehearse",rehearsalBody(latest4))));
  check("editor submits replacement revision",(await rpc(e,"pilot_submit",pilotFixture("conflict",5))).ok());
  const latest5=await newest();
  const reviewRaces=await Promise.all([rpc(r,"pilot_review",reviewBody(latest5)),rpc(r,"pilot_review",reviewBody(latest5))]);
  check("concurrent approval creates exactly one immutable review",reviewRaces.filter(a=>a.ok()).length===1 && reviewRaces.filter(a=>a.status()===409).length===1);
  await p.reload();
  const pPanel=p.locator("section").filter({has:p.getByRole("heading",{name:"Private pilot source drafts",exact:true})});
  const rehearseForm=pPanel.locator("form").filter({has:p.getByRole("button",{name:"Rehearse private promotion",exact:true})});
  await rehearseForm.locator('input[name="confirmation"]').check();
  await rehearseForm.locator('textarea[name="note"]').fill("Private-only mapping rehearsal");
  await click(p,"Rehearse private promotion");
  const done=await newest();
  check("publisher rehearses only the private approved revision via browser",done.state==="rehearsed" && done.dispositions.aid.disposition==="withheld" && done.dispositions.tuition.disposition==="withheld" && done.dispositions.housing.disposition==="candidate_only");
  const offline=async()=>{const r=await guest.request.get(base+"/reading");if(!r.ok())throw Error();return r.text()};
  check("unpublished pilot absent from reading",!(/Synthetic Pilot Evidence|qa-pilot/.test(await offline())));
  check("pilot review and rehearsal change no public catalog contents",(await entirePublic())===publicBefore);
  check("new screenshot is synthetic only and carries no credentials",!(await pPanel.innerText()).match(/@|eyJ|password|secret|token/i));
  await pPanel.screenshot({path:"test-results/synthetic/pilot-review.png"});
  // Deterministic lock/revocation interleaving in disposable real Postgres:
  // hold the stream row, begin an authenticated review, observe it blocked,
  // revoke the reviewer while holding that lock, then release and prove denial.
  check("new revision available for lock/offboarding proof",(await rpc(e,"pilot_submit",pilotFixture("relative_offer",6))).ok());
  const latest6=await newest();
  const reviewerId=fixtures.reviewer.id;
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(reviewerId))throw Error("Bad synthetic reviewer");
  const dbArgs=["exec","-i","supabase_db_eger-ci-test","psql","-U","postgres","-d","postgres","-At","-v","ON_ERROR_STOP=1"];
  // Dedicated permit only for this disposable fixture. No real switch or staff changes.
  const inspect={item:latest6.id,operation:"inspect",expected:null,decisions:{},note:null};
  const stateOf=async page=>{
    const response=await rpc(page,"editorial",inspect);
    if(!response.ok())throw Error("No fixture state");
    return response.json();
  };
  check("editorial default off",await forbidden(await rpc(e,"editorial",inspect)));
  const people=[fixtures.editor.id,reviewerId,fixtures.publisher.id];
  if(![...people,latest6.id].every(id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)))throw Error();
  const fixtureSQL=sql=>execFileSync("docker", [...dbArgs,"-c",sql],{stdio:"ignore"});
  fixtureSQL(`begin;
    insert into eger_private.editorial_switch values('fixture',now()+interval '2 hours');
    insert into eger_private.editorial_identity select actor,actor from eger_private.staff
      where actor in ('${people.join("','")}');
    insert into eger_private.editorial_permit(draft,scope,editor,reviewer,publisher,fields,expires_at)
      values('${latest6.id}','fixture','${people.join("','")}',array['housing','aid'],now()+interval '1 hour');
    commit;`);
  check("editorial anon and student denied",[401,403].includes((await rpc(guest,"editorial",inspect,true)).status())&&await forbidden(await rpc(guest,"editorial",inspect)));
  const initial=await stateOf(e);
  check("only fixture current cost eligible",initial.phase==="pending"&&JSON.stringify(initial.allowed)==='["housing"]');
  const confirmBody={...inspect,operation:"confirm",expected:initial.fingerprint,note:"Synthetic editor attestation"};
  check("wrong actor cannot confirm",await forbidden(await rpc(r,"editorial",confirmBody)));
  check("editorial cross-origin mutation blocked",(await post(e,{action:"editorial_confirm",item:latest6.id,fingerprint:initial.fingerprint,note:"Fixture check"},"https://other.invalid")).status()===403);
  const gateForm=(page,op)=>page.locator('form:has(button[value="editorial_'+op+'"])');
  async function submitGate(page,op,label){
    stage="editorial "+op;
    await gateForm(page,op).locator('textarea[name=note]').fill("Synthetic independent check");
    await click(page,label);
  }
  await e.reload();
  const privateHeaders=(await e.request.get(base+"/staff/workspace")).headers();
  check("editorial workspace prevents shared caching",privateHeaders["cache-control"]?.includes("no-store"));
  await submitGate(e,"confirm","Confirm draft");
  check("editor confirms exact immutable revision",(await stateOf(e)).phase==="confirmed");
  check("editorial replay denied",(await rpc(e,"editorial",confirmBody)).status()===409);
  await r.reload();
  stage="editorial field review";
  const selects=gateForm(r,"review").locator("select");
  check("every claim needs a decision",await selects.count()===latest6.claims.length);
  for(const field of await selects.all())await field.selectOption((await field.getAttribute("name"))==="field_housing"?"verify":"withhold");
  await submitGate(r,"review","Record review");
  const reviewed=await stateOf(p);
  check("reviewed snapshot withheld until authorized",reviewed.phase==="reviewed"&&reviewed.checks.aid==="withhold"&&Object.keys(reviewed.projection).length===0);
  await p.reload();
  await submitGate(p,"authorize","Authorize privately");
  const authz=await stateOf(p);
  check("authorization projects only the allowed value",authz.phase==="authorized"&&JSON.stringify(authz.projection)==='{"housing":12000}'&&await visible(p,"Private fields"));
  check("no public or offline projection",(await entirePublic())===publicBefore&&!/Synthetic Pilot Evidence|qa-pilot/.test(await offline()));
  const retract={...inspect,operation:"withdraw",expected:authz.fingerprint,note:"Synthetic rollback"};
  const pair=await Promise.all([rpc(p,"editorial",retract),rpc(p,"editorial",retract)]);
  check("concurrent withdrawal produces one immutable event",pair.filter(x=>x.ok()).length===1&&pair.filter(x=>x.status()===409).length===1);
  const afterWithdrawal=await stateOf(r);
  check("withdrawn private fields disappear",afterWithdrawal.phase==="withdrawn"&&Object.keys(afterWithdrawal.projection).length===0);
  const hold=spawn("docker",dbArgs,{stdio:["pipe","pipe","pipe"]});
  let unlocked=false, output="";
  hold.stderr.resume();
  try {
    const lockPid=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Lock holder not ready")),8000);
      hold.on("error",e=>{clearTimeout(timer);reject(e)});
      hold.on("exit",()=>{clearTimeout(timer);reject(Error("Lock holder exited"))});
      hold.stdout.on("data",b=>{
        output+=b.toString();
        const m=output.match(/LOCKED:(\d+)/);
        if(m){clearTimeout(timer);resolve(Number(m[1]));}
      });
      hold.stdin.write("begin; select revision from eger_private.pilot_heads where college='qa-pilot' and cycle='Fall 2027' and round='RD' for update; select 'LOCKED:'||pg_backend_pid();\n");
    });
    const heldReview=rpc(r,"pilot_review",reviewBody(latest6));
    let waiting=false;
    for(let attempt=0;attempt<30&&!waiting;attempt++){
      const result=execFileSync("docker",[...dbArgs,"-c", "select exists(select 1 from pg_stat_activity where "+lockPid+"=any(pg_blocking_pids(pid)))"],{encoding:"utf8"}).trim();
      waiting=result==="t";
      if(!waiting) await new Promise(resolve=>setTimeout(resolve,100));
    }
    check("real reviewer transaction is blocked on stream head",waiting);
    const holderDone=new Promise((resolve,reject)=>hold.on("exit",code=>code===0?resolve():reject(Error("Lock holder failed"))));
    hold.stdin.end("delete from eger_private.staff where actor='"+reviewerId+"' and duty='reviewer'; commit;\n");
    await holderDone; unlocked=true;
    check("in-flight review denied after reviewer revocation",await forbidden(await heldReview));
    const still=(await (await rpc(p,"pilot_queue")).json()).find(d=>d.id===latest6.id);
    check("revoked in-flight decision wrote no receipt",still?.state==="pending");
  } finally {
    if(!unlocked){hold.stdin.destroy();hold.kill();}
    // Fixed synthetic row only, restore for subsequent historic checks.
    execFileSync(process.env.EGER_TEST_CLI,["db","query","insert into eger_private.staff(actor,duty) values('"+reviewerId+"','reviewer') on conflict(actor) do update set duty='reviewer'"],{stdio:"ignore"});
  }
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
  await e.getByText("Comprehensive fact evidence (optional)",{exact:true}).click();
  const fillFact=async(key,value,select=false,zone=null)=>{
    const field=e.locator('[name="fact_'+key+'_value"]');
    if(select) await field.selectOption(value); else await field.fill(value);
    await e.locator('[name="fact_'+key+'_source"]').fill("https://qa.invalid/"+key.replaceAll("_","-"));
    await e.locator('[name="fact_'+key+'_date"]').fill(specimen.verified_date);
    if(zone) await e.locator('[name="fact_'+key+'_zone"]').selectOption(zone);
  };
  await fillFact("tuition","28000"); await fillFact("living","12000");
  await fillFact("fees","1400"); await fillFact("travel","1000");
  await fillFact("sat","optional",true); await fillFact("english","waiver-possible",true);
  await fillFact("aid_route","merit-based",true); await fillFact("aid_eligibility","conditional",true);
  await fillFact("cover_tuition","full",true); await fillFact("cover_living","excluded",true);
  await fillFact("cover_travel","excluded",true);
  await fillFact("admission_clock","23:59",false,"America/New_York");
  await fillFact("aid_clock","17:00",false,"America/New_York");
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
  const directory = await guest.locator("body").innerText();
  check("private pilot details absent from public Explore", !/Synthetic Pilot Evidence|Prior-year costs only|Private pilot source drafts/.test(directory));
  const sample = await guest.locator(".college-row").filter({hasText:"Pine Junction University"}).first().innerText();
  check("public directory separates aid eligibility and dates",sample.includes("may apply") && sample.includes("award not guaranteed") && sample.includes("2027-01-05") && sample.includes("2027-01-15"));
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
  check("public profile renders published closing times with verified EAT conversion", await visible(guest,"2027-02-13 07:59 EAT") && await visible(guest,"2027-02-02 01:00 EAT"));
  check("reviewed tuition, fee and travel estimates retain USD",await visible(guest,"$28,000.00 USD / year") && await visible(guest,"$1,400.00 USD / year") && await visible(guest,"$1,000.00 USD / year"));
  check("international aid coverage is separate from eligibility",await visible(guest,"Full coverage of this category") && await visible(guest,"Excluded from this aid route") && await visible(guest,"Conditional eligibility"));
  check("SAT and English policy are independently visible",await visible(guest,"Test optional") && await visible(guest,"Waiver may be available"));
  check("catalog screenshot contains no private credentials", !/@|eyJ|password|secret|token/i.test(await guest.locator("body").innerText()));
  await guest.screenshot({path:"test-results/synthetic/catalog.png",fullPage:true});
  await guest.goto(base + "/colleges");
  await guest.getByRole("checkbox",{name:"Compare "+specimen.name}).check();
  await guest.getByRole("checkbox",{name:"Compare Northfield University"}).check();
  await guest.getByRole("link",{name:"Compare two",exact:false}).first().click();
  await guest.waitForURL(base+"/compare");
  check("new publication available to public reading",(await offline()).includes(specimen.name));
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
  // A reviewed correction is visible to public and student and leaves private work unchanged.
  const studentPost=(form)=>guest.request.post(base+"/api/session",{headers:{origin:base},form,maxRedirects:0});
  const savedDate=await studentPost({action:"date",college:specimen.college_id,track:"admission",date:"2027-02-05"});
  check("student saves independent target before correction",savedDate.headers().location.endsWith("state=saved"));
  const savedTask=await studentPost({action:"complete",college:specimen.college_id,track:"admission",task:"english"});
  check("student completes task before correction",savedTask.headers().location.endsWith("state=saved"));
  const revision=(date,operation,prior_version)=>({...specimen,admission:date,admission_url:date?"https://qa.invalid/admission-updated":null,aid:null,aid_url:null,revision_operation:operation,prior_version});
  await e.reload();
  await e.locator('select[name="operation"]').selectOption("correct");
  await e.locator('input[name="base_version"]').fill("1");
  await e.locator('input[name="college"]').fill(specimen.college_id);
  await e.locator('input[name="name"]').fill(specimen.name);
  await e.locator('input[name="source"]').fill(specimen.source_url);
  await e.locator('textarea[name="evidence"]').fill("Fictional revised deadline evidence");
  await e.locator('input[name="date"]').fill(specimen.verified_date);
  await e.locator('input[name="admission"]').fill("2027-02-25");
  await e.locator('input[name="admission_url"]').fill("https://qa.invalid/admission-updated");
  await e.getByText("Comprehensive fact evidence (optional)",{exact:true}).click();
  await fillFact("tuition","30000");
  await click(e,"Submit for review");
  const correctedId=(await (await rpc(e,"queue")).json()).find(d=>d.college===specimen.college_id && d.operation==="correct" && d.base_version===1)?.id;
  check("editor submits correction referencing version one through form",Boolean(correctedId));
  const competing=await rpc(e,"submit_revision",revision("2027-03-01","correct",1));
  check("second correction shares original base version",competing.ok());
  const competingId=await competing.json();
  const dec=(id,action="publish")=>({...decision,item:id,action});
  check("publisher cannot bypass correction review",await forbidden(await rpc(p,"decide",dec(correctedId))));
  check("reviewer approves first correction", (await rpc(r,"decide",dec(correctedId,"approve"))).ok());
  check("reviewer approves competing correction", (await rpc(r,"decide",dec(competingId,"approve"))).ok());
  await guest.goto(base+"/colleges/"+specimen.college_id);
  check("approval alone leaves previous date live",await visible(guest,"2027-02-12"));
  check("publisher publishes correction", (await rpc(p,"decide",dec(correctedId))).ok());
  const staleCorrection=await rpc(p,"decide",dec(competingId));
  check("stale reviewed correction rejected",staleCorrection.status()===409 && (await staleCorrection.json()).code==="23505");
  await guest.reload();
  check("public shows corrected date, not previous",await visible(guest,"2027-02-25") && !(await visible(guest,"2027-02-12")) && await visible(guest,"$30,000.00 USD / year") && !(await visible(guest,"$28,000.00 USD / year")));
  await guest.goto(base+"/student");
  const planSection=guest.locator("section").filter({has:guest.getByRole("heading",{name:specimen.name,exact:true})});
  check("student sees corrected date with saved target and task",await planSection.getByText("2027-02-25",{exact:false}).first().isVisible() && await planSection.getByLabel("Admission target").inputValue()==="2027-02-05" && await planSection.getByRole("button",{name:"Reopen Verify English requirements"}).isVisible());
  const withdrawal=await rpc(e,"submit_revision",revision(null,"withdraw",2));
  check("editor submits withdrawal with no deadline facts",withdrawal.ok());
  const withdrawalId=await withdrawal.json();
  check("reviewer approves withdrawal",(await rpc(r,"decide",dec(withdrawalId,"approve"))).ok());
  check("publisher withdraws independently approved record",(await rpc(p,"decide",dec(withdrawalId))).ok());
  await guest.goto(base+"/colleges");
  check("withdrawn publication removed on refresh",!(await offline()).includes(specimen.name));
  check("withdrawn record removed from Explore",!(await visible(guest,specimen.name)));
  const missingProfile=await guest.goto(base+"/colleges/"+specimen.college_id);
  check("withdrawn profile unavailable",missingProfile.status()===404 || await visible(guest,"This page could not be found"));
  await guest.goto(base+"/student");
  check("existing student plan survives withdrawal",await visible(guest,"College information withdrawn") && await planSection.getByLabel("Admission target").inputValue()==="2027-02-05" && await planSection.getByRole("button",{name:"Reopen Verify English requirements"}).isVisible());
  const tombstone=await guest.request.get(rest+"/eger_catalog?college=eq."+specimen.college_id+"&select=version,withdrawn,admission_date,aid_date,facts",{headers:{apikey:key}});
  check("withdrawn public projection contains no active dates",JSON.stringify(await tombstone.json())===JSON.stringify([{version:3,withdrawn:true,admission_date:null,aid_date:null,facts:{}}]));
  const withdrawnPage=await browser.newPage();
  await withdrawnPage.request.post(base+"/api/session",{headers:{origin:base},form:{action:"login",student:"b"},maxRedirects:0});
  const btoken=(await withdrawnPage.context().cookies()).find(c=>c.name==="eger-test")?.value;
  const bsave=await withdrawnPage.request.post(rest+"/eger_applications",{headers:{apikey:key,Authorization:"Bearer "+btoken},data:{college:specimen.college_id,cycle:"Fall 2027"}});
  check("new student cannot save withdrawn college",Boolean(btoken)&&await forbidden(bsave));
  check("withdrawal screenshot contains no private credentials", !/@|eyJ|password|secret|token/i.test(await guest.locator("body").innerText()));
  await guest.screenshot({path:"test-results/synthetic/withdrawal.png",fullPage:true});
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
  const signedOutReviewToken=await token(r);
  check("reviewer token remains current immediately before logout",Boolean(signedOutReviewToken) && (await (await rpc(r,"duty")).json())==="reviewer");
  await click(r, "Sign out");
  check("sign-out clears staff cookie", !(await token(r)) && await visible(r, "Signed out."));
  const reuse=await r.request.post(rest+"/rpc/eger_staff_pilot_review",{headers:{apikey:key,Authorization:"Bearer "+signedOutReviewToken,"Content-Type":"application/json"},data:reviewBody(latest6)});
  check("signed-out reviewer token cannot perform direct pilot mutation",Boolean(signedOutReviewToken) && await forbidden(reuse));
  const badLogout = await post(r, { action: "logout" });
  check("unconfirmed staff logout is reported", badLogout.status() === 303 && badLogout.headers().location.endsWith("?state=unconfirmed"));
  console.log("PASS: " + passed + " real staff browser and RPC checks");
} catch {
  console.error("Staff checks failed at: " + stage);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
