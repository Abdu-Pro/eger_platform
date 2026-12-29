import { pilotFixture } from "./pilot-fixture.mjs";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { test, after } from "node:test";
import assert from "node:assert/strict";

const db = new PGlite();
after(() => db.close());
const install = (path) => db.exec(readFileSync(path, "utf8"));
await install("tests/claims.sql");
for (const name of readdirSync("supabase/migrations")
  .filter((n) => n.endsWith(".sql"))
  .sort())
  await install("supabase/migrations/" + name);

const uid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [alice, bob, editor, reviewer, publisher, other] = [1, 2, 3, 4, 5, 6].map(
  uid,
);
await db.exec(`insert into eger_private.staff values
 ('${editor}','editor'), ('${reviewer}','reviewer'), ('${publisher}','publisher'), ('${other}','editor')`);

// Only the harness can choose claims. Every assertion runs after SET LOCAL ROLE.
function request(person, sql, params = [], aal = "aal2", more = {}) {
  return db.transaction(async (tx) => {
    const role = person === null ? "anon" : "authenticated";
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ ...more, sub: person, aal }),
    ]);
    await tx.exec("set local role " + role);
    const {
      rows: [r],
    } = await tx.query(
      "select current_user as actor,auth.uid() as id,rolsuper,rolbypassrls from pg_roles where rolname=current_user",
    );
    assert.deepEqual(r, {
      actor: role,
      id: person || null,
      rolsuper: false,
      rolbypassrls: false,
    });
    return (await tx.query(sql, params)).rows;
  });
}
const deny = (promise, code = "42501") => assert.rejects(promise, { code });
const count = async (user, sql, n, params = []) =>
  assert.equal((await request(user, sql, params)).length, n);
const catalog = "select * from eger_catalog";
const drafts = "select * from eger_private.drafts";
const history = "select * from eger_private.events";
const submit = `insert into eger_private.drafts(college,cycle,display_name,source,evidence,checked_on)
 values ('northfield',$1,'Northfield University',$2,'Synthetic sample',current_date-$3::int) returning id`;
const sample = ["Fall 2027", "https://northfield.invalid/sample", 0];
const decide = (
  user,
  id,
  action,
  a = true,
  b = true,
  note = null,
  level = "aal2",
) =>
  request(
    user,
    "select eger_private.decide($1,$2,$3,$4,$5)",
    [id, action, a, b, note],
    level,
  );

let item;
test("anonymous cannot read drafts or create catalog entries", async () => {
  await deny(request(null, drafts));
  await deny(request(null, "insert into eger_catalog default values"));
  await count(null, catalog, 0);
});
test("student and low assurance sessions cannot submit or assign staff", async () => {
  await deny(request(alice, submit, sample));
  await deny(request(editor, submit, sample, "aal1"));
  await deny(request(editor, "update eger_private.staff set duty='publisher'"));
  await deny(request(alice, "select * from eger_private.staff"));
});
test("only a complete sample source can be submitted", async () => {
  await deny(
    request(editor, submit, [sample[0], "https://example.org", 0]),
    "23514",
  );
  item = (await request(editor, submit, sample))[0].id;
  await count(editor, drafts, 1);
  await count(other, drafts, 0);
  await count(alice, drafts, 0);
  await count(reviewer, drafts, 1);
  await count(null, catalog, 0);
  await deny(
    request(editor, "update eger_private.drafts set evidence='changed'"),
  );
});
test("an editor promoted to reviewer still cannot approve their submission", async () => {
  await db.query(
    "update eger_private.staff set duty='reviewer' where actor=$1",
    [editor],
  );
  await deny(decide(editor, item, "approve"));
  await db.query("update eger_private.staff set duty='editor' where actor=$1", [
    editor,
  ]);
});
test("no student, editor, low assurance or premature publication", async () => {
  await deny(decide(alice, item, "approve"));
  await deny(decide(editor, item, "publish"));
  await deny(decide(reviewer, item, "approve", true, true, null, "aal1"));
  await deny(decide(publisher, item, "publish"));
  await deny(request(publisher, "insert into eger_catalog default values"));
  await deny(
    request(reviewer, "insert into eger_private.events default values"),
  );
});
test("both checks required and stale or future evidence blocked", async () => {
  for (const [a, b] of [
    [false, true],
    [true, null],
  ])
    await deny(decide(reviewer, item, "approve", a, b), "23514");
  for (const age of [91, -1]) {
    const [{ id }] = await request(editor, submit, [
      "Fall 2028",
      sample[1],
      age,
    ]);
    await deny(decide(reviewer, id, "approve"), "23514");
  }
});
test("return requires a reason and blocks later publication", async () => {
  const [{ id }] = await request(other, submit, sample);
  await deny(decide(reviewer, id, "return"), "23514");
  await decide(reviewer, id, "return", false, false, "Check cycle");
  await deny(decide(publisher, id, "publish"));
  await deny(decide(reviewer, id, "approve"), "23505");
  await count(editor, history, 0);
  const own = (await request(other, "select public.eger_staff_queue() as queue"))[0].queue;
  assert.equal(own.find((d) => d.id === id).return_reason, "Check cycle");
  const unrelated = (await request(editor, "select public.eger_staff_queue() as queue"))[0].queue;
  assert.ok(!unrelated.some((d) => d.id === id));
});
test("review alone does not publish, even after role reassignment", async () => {
  await decide(reviewer, item, "approve");
  await count(null, catalog, 0);
  await deny(decide(reviewer, item, "publish"));
  await db.query(
    "update eger_private.staff set duty='publisher' where actor=$1",
    [reviewer],
  );
  await deny(decide(reviewer, item, "publish"));
  await db.query(
    "update eger_private.staff set duty='reviewer' where actor=$1",
    [reviewer],
  );
});
test("publication projects only catalog fields and records immutable history", async () => {
  await decide(publisher, item, "publish");
  const rows = await request(null, catalog);
  assert.equal(rows.length, 1);
  assert.deepEqual(Object.keys(rows[0]), [
    "college",
    "cycle",
    "display_name",
    "source",
    "checked_on",
    "admission_date","admission_source","aid_date","aid_source","version","withdrawn","facts",
  ]);
  await count(editor, history, 2);
  await count(alice, history, 0);
  await deny(request(reviewer, "delete from eger_private.events"));
  await deny(
    request(publisher, "update eger_catalog set display_name='changed'"),
  );
});
const plans = "select * from eger_applications";
const tasks = "select * from eger_tasks";
const plan =
  "insert into eger_applications(college,cycle) values ('northfield','Fall 2027') returning owner_id";
const task =
  "insert into eger_tasks(college,cycle,track,task) values ('northfield','Fall 2027','admission','english') returning owner_id";
test("anonymous and missing identities fail closed", async () => {
  for (const sql of [plans, tasks, plan, task]) await deny(request(null, sql));
  await deny(request(undefined, plan));
});
test("owner creates once, unpublished college cycles fail", async () => {
  assert.deepEqual(await request(alice, plan), [{ owner_id: alice }]);
  await deny(request(alice, plan), "23505");
  await deny(request(alice, plan.replace("2027", "2028")));
  await count(alice, task, 1);
  await deny(request(alice, task), "23505");
});
test("no forged application or task ownership, no reparenting", async () => {
  for (const sql of [plan, task]) {
    const forged = sql
      .replace("(college", "(owner_id,college")
      .replace("values (", "values ($1,");
    await deny(request(alice, forged, [bob]));
  }
  await deny(request(alice, "update eger_applications set owner_id=$1", [bob]));
  await deny(request(alice, "update eger_tasks set cycle='Fall 2028'"));
});
test("an existing plan for someone else cannot satisfy a task link", async () => {
  await deny(request(bob, task), "23503");
  await deny(request(alice, task.replace("2027", "2028")), "23503");
  await deny(request(alice, task.replace("admission", "funding")), "23514");
});
test("students and staff cannot inspect, change or delete another plan", async () => {
  for (const user of [bob, editor, reviewer, publisher, undefined]) {
    for (const sql of [
      plans,
      tasks,
      "update eger_tasks set done=true returning *",
      "update eger_applications set admission_target=current_date returning *",
      "delete from eger_tasks returning *",
      "delete from eger_applications returning *",
    ])
      await count(user, sql, 0);
  }
});
test("independent targets and task changes in the same college cycle", async () => {
  await count(bob, plan, 1);
  await count(bob, task, 1);
  await count(
    alice,
    "update eger_applications set admission_target='2027-01-01' returning *",
    1,
  );
  await count(alice, "update eger_tasks set done=true returning *", 1);
  await count(
    alice,
    plans + " where admission_target is not null and funding_target is null",
    1,
  );
  await count(bob, plans + " where admission_target is null", 1);
  await count(bob, tasks + " where done", 0);
  await count(alice, tasks + " where done", 1);
});
test("task removal and application cascade stay owner scoped", async () => {
  await count(alice, "delete from eger_tasks returning *", 1);
  await count(alice, task, 1);
  await count(alice, "delete from eger_applications returning *", 1);
  await count(alice, tasks, 0);
  await count(bob, tasks, 1);
});
test("deleting the synthetic account clears its private rows only", async () => {
  await db.query("delete from auth.users where id=$1", [bob]);
  await count(bob, plans, 0);
  await count(bob, tasks, 0);
  await count(null, catalog, 1);
});

test("staff RPCs expose only authorized projections and reject anonymous callers", async () => {
  await deny(request(null, "select public.eger_staff_queue()"));
  assert.deepEqual(
    await request(alice, "select public.eger_staff_duty() as role"),
    [{ role: null }],
  );
  assert.deepEqual(
    await request(
      editor,
      "select public.eger_staff_queue() as queue",
      [],
      "aal1",
    ),
    [{ queue: [] }],
  );
  const { queue: rows } = (
    await request(publisher, "select public.eger_staff_queue() as queue")
  )[0];
  assert.ok(rows.some((d) => d.state === "publish"));
  assert.ok(rows.every((d) => !("author" in d)));
  await deny(
    request(
      alice,
      "select public.eger_staff_decide($1,'publish',true,true,null)",
      [item],
    ),
  );
});
test("date facts require specific sources, independent approval and immutable projection",async()=>{
  const submitDates="select public.eger_staff_submit_dates('qa-dates','Fall 2027','QA Dates','https://qa.invalid/catalog','Synthetic facts',current_date,$1,$2,$3,$4) as id";
  const args=["2027-02-12","https://qa.invalid/admission","2027-02-01","https://qa.invalid/aid"];
  await deny(request(alice,submitDates,args));
  await deny(request(editor,submitDates,args,"aal1"));
  await deny(request(null,submitDates,args));
  await deny(request(editor,submitDates,[args[0],null,args[2],args[3]]),"23514");
  await deny(request(editor,submitDates,[args[0],"https://example.org",args[2],args[3]]),"23514");
  const [{id}]=await request(editor,submitDates,args);
  await count(null,catalog+" where college='qa-dates'",0);
  await deny(decide(publisher,id,"publish"));
  await decide(reviewer,id,"approve");
  await count(null,catalog+" where college='qa-dates'",0);
  await decide(publisher,id,"publish");
  const [row]=await request(null,"select admission_date::text,aid_date::text,admission_source,aid_source from eger_catalog where college='qa-dates'");
  assert.equal(row.admission_date,"2027-02-12");
  assert.equal(row.aid_date,"2027-02-01");
  assert.equal(row.admission_source,args[1]);
  assert.equal(row.aid_source,args[3]);
  await deny(request(publisher,"update eger_catalog set admission_date=current_date where college='qa-dates'"));
  await deny(request(editor,"update eger_private.drafts set aid_date=current_date where id=$1",[id]));
  const save="insert into eger_applications(college,cycle) values ('qa-dates','Fall 2027') returning owner_id";
  await count(alice,save,1);
  await db.exec("update eger_catalog set checked_on=current_date-91 where college='qa-dates'");
  await deny(request(bob,save));
  await count(alice,"select * from eger_applications where college='qa-dates'",1);
  await count(alice,"update eger_applications set admission_target='2027-02-01' where college='qa-dates' returning *",1);
  await count(alice,"delete from eger_applications where college='qa-dates' returning *",1);

});
test("reviewed correction and withdrawal preserve saved targets and prevent stale publication",async()=>{
  const submitRev="select public.eger_staff_submit_revision('qa-revisions','Fall 2027','QA Revisions','https://qa.invalid/catalog','Synthetic correction evidence',current_date,$1,$2,null,null,$3,$4) as id";
  const args=(date,op,base)=>[date,date?"https://qa.invalid/admission":null,op,base];
  const make=async(date,op,base)=>(await request(editor,submitRev,args(date,op,base)))[0].id;
  const initial=await make("2027-02-12","new",0);
  await decide(reviewer,initial,"approve");await decide(publisher,initial,"publish");
  const plan="insert into public.eger_applications(college,cycle,admission_target) values ('qa-revisions','Fall 2027','2027-02-01') returning owner_id";
  await count(alice,plan,1);
  await count(alice,"insert into eger_tasks(college,cycle,track,task,done) values ('qa-revisions','Fall 2027','admission','english',true) returning task",1);
  const correct=await make("2027-02-22","correct",1);
  const conflicting=await make("2027-03-01","correct",1);
  await deny(request(alice,submitRev,args("2027-02-22","correct",1)));
  await deny(decide(publisher,correct,"publish"));
  await decide(reviewer,correct,"approve");await decide(reviewer,conflicting,"approve");
  const projection="select version,withdrawn,admission_date::text from eger_catalog where college='qa-revisions'";
  assert.deepEqual(await request(null,projection),[{version:1,withdrawn:false,admission_date:"2027-02-12"}]);
  await decide(publisher,correct,"publish");
  await deny(decide(publisher,conflicting,"publish"),"23505");
  await deny(decide(publisher,correct,"publish"),"23505");
  assert.deepEqual(await request(null,projection),[{version:2,withdrawn:false,admission_date:"2027-02-22"}]);
  assert.deepEqual(await request(alice,"select admission_target::text from eger_applications where college='qa-revisions'"),[{admission_target:"2027-02-01"}]);
  await deny(request(editor,submitRev,args("2027-03-01","withdraw",2)),"23514");
  const withdrawal=await make(null,"withdraw",2);
  await decide(reviewer,withdrawal,"approve");await decide(publisher,withdrawal,"publish");
  assert.deepEqual(await request(null,projection),[{version:3,withdrawn:true,admission_date:null}]);
  await deny(request(other,plan));
  await count(alice,"select * from eger_tasks where college='qa-revisions' and done",1);
  await count(alice,"update eger_applications set admission_target='2027-02-02' where college='qa-revisions' returning *",1);
  await deny(request(null,"select * from eger_private.catalog_revisions"));
  await count(alice,"select * from eger_private.catalog_revisions",0);
  await count(editor,"select * from eger_private.catalog_revisions",0);
  const revisions=await request(reviewer,"select version,snapshot->>'admission_date' as admission_date from eger_private.catalog_revisions where college='qa-revisions' order by version");
  assert.deepEqual(revisions,[{version:1,admission_date:"2027-02-12"},{version:2,admission_date:"2027-02-22"},{version:3,admission_date:null}]);
  await deny(request(publisher,"update eger_private.catalog_revisions set snapshot='{}'"));
  await deny(request(publisher,"delete from eger_private.catalog_revisions"));
  const restore=await make("2027-03-01","correct",3);
  await decide(reviewer,restore,"approve");await deny(decide(publisher,restore,"publish"),"23505");
});
test("comprehensive facts require typed value, independent sourced review, valid wall times and coherent funding",async()=>{
  const submit="select public.eger_staff_submit_evidence('qa-full','Fall 2027','QA Full','https://qa.invalid/catalog','Synthetic complete evidence',current_date,$1,'https://qa.invalid/admission',null,null,'new',0,$2) as id";
  const today=new Date().toISOString().slice(0,10), past=new Date(Date.now()-91*86400000).toISOString().slice(0,10);
  const f=(value,checked_on=today)=>({value,source:"https://qa.invalid/facts",checked_on});
  const facts={tuition:f("28000"),living:f("12000"),sat:f("optional"),english:f("waiver-possible"),aid_route:f("merit-based"),aid_eligibility:f("may-apply"),cover_tuition:f("full"),cover_travel:f("excluded"),admission_clock:{...f("23:59"),zone:"America/New_York"}};
  await deny(request(alice,submit,["2027-01-15",facts]));
  await deny(request(editor,submit,["2027-01-15",facts],"aal1"));
  for(const invalid of [
    {...facts,tuition:f("-1")},
    {...facts,tuition:{value:"28000",checked_on:today}},
    {...facts,tuition:f("28000",past)},
    {...facts,aid_route:f("none")},
    {...facts,sat:f("guaranteed acceptance")},
    {...facts,admission_clock:{...f("23:59"),zone:"EST"}},
    {...facts,aid_clock:{...f("12:00"),zone:"UTC"}},
    {...facts,unknown_key:f("arbitrary")},
    {...facts,tuition:{...f("100"),secret:"private"}},
  ]) await deny(request(editor,submit,["2027-01-15",invalid]),"23514");
  await deny(request(editor,submit,["2027-03-14",{admission_clock:{...f("02:30"),zone:"America/New_York"}}]),"23514");
  await deny(request(editor,submit,["2027-11-07",{admission_clock:{...f("01:30"),zone:"America/New_York"}}]),"23514");
  const [{id}]=await request(editor,submit,["2027-01-15",facts]);
  await deny(decide(publisher,id,"publish"));
  await decide(reviewer,id,"approve");
  await count(null,"select * from eger_catalog where college='qa-full'",0);
  await decide(publisher,id,"publish");
  const [row]=await request(null,"select facts from eger_catalog where college='qa-full'");
  assert.deepEqual(row.facts,facts);
  await deny(request(publisher,"update eger_catalog set facts='{}' where college='qa-full'"));
  const old=await request(editor,"select public.eger_staff_submit_revision('qa-full','Fall 2027','QA Full','https://qa.invalid/catalog','Legacy correction',current_date,null,null,null,null,'correct',1) as id");
  await decide(reviewer,old[0].id,"approve");
  await deny(decide(publisher,old[0].id,"publish"),"23514");
});

// Pilot source staging is independent of the public catalog and approval workflow.
const pilotSubmit=(person,fixture,aal="aal2")=>request(person,"select public.eger_staff_pilot_submit($1,$2,$3,$4,$5,$6) as id",[
  fixture.college_id,fixture.intake,fixture.name,fixture.application_round,fixture.revision_number,JSON.stringify(fixture.source_claims)],aal);
const pilotQueue=async(person,aal="aal2")=>(await request(person,"select public.eger_staff_pilot_queue() as q",[],aal))[0].q;
test("pilot source registry denies external hosts and URL confusion",async()=>{
  const good=pilotFixture();
  await deny(pilotSubmit(editor,good)); // Fictional namespace disabled by default.
  await deny(request(editor,"insert into eger_private.pilot_fixture_enabled values(true)"));
  await db.exec("insert into eger_private.pilot_fixture_enabled values(true)");

  for(const src of ["http://qa.invalid/aid","https://qa.invalid.attacker.com/aid","https://qa.invalid@attacker.com/aid","https://qa.invalid:443/aid","https://qa.invalid/aid?x=y","https://qa.invalid/aid#x","https://qa.invalid/a/../aid","https://qa.invalid/a//aid","https://qa.invalid/%2e/aid","https://college.harvard.edu/admissions/apply"]){
    const bad=structuredClone(good);bad.source_claims[0].sources=[src];
    await deny(pilotSubmit(editor,bad),"23514");
  }
  const r=await request(editor,"select eger_private.pilot_source('harvard','https://college.harvard.edu/admissions/apply/first-year-applicants') as valid");
  assert.equal(r[0].valid,true);
  const x=await request(editor,"select eger_private.pilot_source('yale','https://college.harvard.edu/admissions/apply') as valid");
  assert.equal(x[0].valid,false);
});
test("pilot draft is editor-only with MFA and immutable; no public path",async()=>{
  const fixture=pilotFixture();
  await deny(pilotSubmit(null,fixture));
  await deny(pilotSubmit(alice,fixture));
  await deny(pilotSubmit(reviewer,fixture));
  await deny(pilotSubmit(publisher,fixture));
  await deny(pilotSubmit(editor,fixture,"aal1"));
  await deny(request(editor,"insert into eger_private.pilot_drafts(author,checked_on,college,cycle,display_name,round,revision,claims) values ($1,current_date,'qa-pilot','Fall 2027','Synthetic Pilot Evidence 1','RD',1,$2)",[reviewer,JSON.stringify(fixture.source_claims)]));
  await deny(pilotSubmit(editor,{...fixture,name:"Misleading institution"}),"23514");

  const before=await request(null,"select count(*)::int n from public.eger_catalog");
  const [{id}]=await pilotSubmit(editor,fixture);
  assert.equal((await pilotQueue(editor)).length,1);
  assert.equal((await pilotQueue(other)).length,0);
  assert.equal((await pilotQueue(alice)).length,0);
  assert.equal((await pilotQueue(editor,"aal1")).length,0);
  assert.equal((await pilotQueue(reviewer)).length,1);
  assert.equal((await pilotQueue(publisher)).length,1);
  await deny(pilotQueue(null));
  await deny(request(editor,"update eger_private.pilot_drafts set revision=2"));
  await deny(request(editor,"delete from eger_private.pilot_drafts"));
  await deny(decide(publisher,id,"publish"));
  assert.deepEqual(await request(null,"select count(*)::int n from public.eger_catalog"),before);
  await deny(pilotSubmit(editor,fixture),"23505");
});
test("pilot preserves relative, conflicting and superseded dates without guessing",async()=>{
  await pilotSubmit(editor,pilotFixture("conflict",2));
  await pilotSubmit(editor,pilotFixture("override",3));
  const q=await pilotQueue(reviewer);
  const details=q.map(d=>d.claims.find(c=>c.key==="aid"));
  assert.equal(details[0].days,7);assert.equal(details[0].date,undefined);
  assert.equal(details[1].kind,"conflict");assert.equal(details[1].date,undefined);
  assert.equal(details[2].prior_date,"2027-01-15");assert.equal(details[2].date,"2027-02-01");
  const cost=q[0].claims.find(c=>c.key==="tuition");
  assert.equal(cost.year,"2026-27");assert.equal(cost.kind,"historical_cost");
});
test("pilot validates closed fields, exact deadline semantics and study-year costs",async()=>{
  const mutations=[
    f=>f.source_claims[0].date="2027-02-30",
    f=>f.source_claims[0].time="24:00",
    f=>f.source_claims[1].date="2027-01-05",
    f=>f.source_claims[1].days=0,
    f=>f.source_claims[8].year="2027-28",
    f=>f.source_claims[8].amount=-10,
    f=>f.source_claims[0].checked_on="2020-01-01",
    f=>f.source_claims[0].secret="disallowed extra key",
    f=>f.source_claims[0].detail="x".repeat(801),
    f=>f.source_claims[0].detail="\n\n\n",
    f=>f.source_claims[0].checked_on="2099-01-01",
    f=>{f.source_claims[0].kind="relative_offer";delete f.source_claims[0].date;delete f.source_claims[0].time;f.source_claims[0].days=7},

    f=>f.source_claims.pop(),
    f=>f.source_claims.push(structuredClone(f.source_claims[0])),
    f=>{f.source_claims[1].kind="conflict";delete f.source_claims[1].days;f.source_claims[1].date="2027-01-05"}
  ];
  for(const mutate of mutations){const f=pilotFixture("relative_offer",4);mutate(f);await deny(pilotSubmit(editor,f),"23514");}
});

test("pilot latest revisions cannot be hidden by historical volume",async()=>{
  for(let rev=4;rev<=7;rev++) await pilotSubmit(editor,pilotFixture("relative_offer",rev));
  const q=await pilotQueue(reviewer);
  assert.deepEqual(q.map(d=>[d.revision,d.latest]),[[5,false],[6,false],[7,true]]);
  const bad=pilotFixture("override",8);bad.source_claims[1].sources=["https://qa.invalid/aid-original"];
  await deny(pilotSubmit(editor,bad),"23514");
  const same=pilotFixture("override",8);same.source_claims[1].prior_date=same.source_claims[1].date;
  await deny(pilotSubmit(editor,same),"23514");
  const conflict=pilotFixture("conflict",8);delete conflict.source_claims[1].positions;
  await deny(pilotSubmit(editor,conflict),"23514");
});
// v0.12: isolated private approval and promotion receipts. The harness
// supplies real session-row identifiers only in its mock Auth schema.
const pilotActors=[editor,reviewer,publisher,other];
const pilotSessions=new Map(pilotActors.map((id,i)=>[id,uid(300+i)]));
for(const [actor,session] of pilotSessions) await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[session,actor]);
const checksFor = draft => Object.fromEntries(draft.claims.map(c=>[c.key,{kind:c.kind,verdict:["unknown","conflict"].includes(c.kind)?"unresolved":"supported_as_stated"}]));
const reviewPilot=(actor,id,action,checks={},cycle=false,reason="Independent QA source review",aal="aal2",sid=pilotSessions.get(actor))=>request(actor,
  "select public.eger_staff_pilot_review($1,$2,$3,$4,$5)",[id,action,JSON.stringify(checks),cycle,reason],aal,{session_id:sid});
const rehearsePilot=(actor,id,confirmation="PRIVATE QA ONLY",reason="Independent QA rehearsal",aal="aal2",sid=pilotSessions.get(actor))=>request(actor,
  "select public.eger_staff_pilot_rehearse($1,$2,$3)",[id,confirmation,reason],aal,{session_id:sid});
const latestPilot=async(actor=reviewer)=>(await pilotQueue(actor)).find(d=>d.college==="qa-pilot"&&d.latest);
const publicState=()=>request(null,"select to_jsonb(c) row from eger_catalog c order by college,cycle");
test("pilot stream head is global and revision insertion is monotonic",async()=>{
 const previous=await latestPilot();
 assert.equal(previous.revision,7);
 await deny(pilotSubmit(editor,pilotFixture("relative_offer",999)),"23505");
 await deny(pilotSubmit(editor,pilotFixture("relative_offer",6)),"23505");
 await pilotSubmit(other,pilotFixture("conflict",8));
 const visible=await pilotQueue(editor);
 assert.equal(visible.find(d=>d.revision===7).latest,false);
 assert.equal(visible.some(d=>d.revision===8),false);
 assert.equal((await latestPilot()).revision,8);
 await deny(reviewPilot(reviewer,previous.id,"approve",checksFor(previous),true),"23505");
});
test("pilot review rejects wrong actors, full-history self-review and invalid session",async()=>{
 const d=await latestPilot(), checks=checksFor(d);
 await deny(reviewPilot(null,d.id,"approve",checks,true));
 await deny(reviewPilot(alice,d.id,"approve",checks,true));
 await deny(reviewPilot(publisher,d.id,"approve",checks,true));
 await deny(reviewPilot(reviewer,d.id,"approve",checks,true,"Reason","aal1"));
 await deny(reviewPilot(reviewer,d.id,"approve",checks,true,"Reason","aal2",uid(999)));
 await deny(reviewPilot(reviewer,d.id,"approve",checks,true,"Reason","aal2",pilotSessions.get(editor)));
 await db.query("update eger_private.staff set duty='reviewer' where actor=$1",[editor]);
 await deny(reviewPilot(editor,d.id,"approve",checks,true));
 await db.query("update eger_private.staff set duty='editor' where actor=$1",[editor]);
 await db.query("update eger_private.staff set duty='reviewer' where actor=$1",[other]);
 await deny(reviewPilot(other,d.id,"approve",checks,true));
 await db.query("update eger_private.staff set duty='editor' where actor=$1",[other]);
 await deny(request(reviewer,"insert into eger_private.pilot_reviews(draft,actor,decision,claim_checks,cycle_checked,reason) values($1,$2,'approve','{}',true,'Direct')",[d.id,reviewer]));
 await deny(rehearsePilot(publisher,d.id));
});
test("pilot exact attestation and returned draft require new revision",async()=>{
 const d=await latestPilot(), checks=checksFor(d);
 for(const bad of [{...checks,aid:{kind:"conflict",verdict:"supported_as_stated"}},{...checks,extra:checks.aid},Object.fromEntries(Object.entries(checks).filter(([k])=>k!=="sat"))])
   await deny(reviewPilot(reviewer,d.id,"approve",bad,true),"23514");
 await deny(reviewPilot(reviewer,d.id,"approve",checks,false),"23514");
 await deny(reviewPilot(reviewer,d.id,"approve",checks,true,"\n\n\n"),"23514");
 await deny(reviewPilot(reviewer,d.id,"return",{},false,"  "),"23514");
 await deny(reviewPilot(reviewer,d.id,"return",checks,true),"23514");
 assert.equal((await latestPilot()).state,"pending");
 await reviewPilot(reviewer,d.id,"return",{},false,"Conflicting instructions require correction");
 assert.equal((await latestPilot()).state,"return");
 await deny(reviewPilot(reviewer,d.id,"approve",checks,true),"23505");
 await deny(rehearsePilot(publisher,d.id));
 const f=pilotFixture("conflict",9);
 f.source_claims[8]={...f.source_claims[8],kind:"conflict",sources:["https://qa.invalid/cost-a","https://qa.invalid/cost-b"],positions:["One synthetic cost estimate","Another synthetic estimate"]};
 delete f.source_claims[8].year;delete f.source_claims[8].amount;
 await pilotSubmit(editor,f);
 assert.equal((await latestPilot()).claims.find(c=>c.key==="tuition").kind,"conflict");
});
test("pilot approval and independent private rehearsal preserve uncertain claims and public contents",async()=>{
 const before=await publicState(), historyBefore=await db.query("select * from eger_private.catalog_revisions order by college,cycle,version");
 const d=await latestPilot(), checks=checksFor(d);
 await reviewPilot(reviewer,d.id,"approve",checks,true);
 assert.equal((await latestPilot()).state,"approve");
 assert.deepEqual((await latestPilot()).claim_checks,checks);
 await deny(reviewPilot(reviewer,d.id,"approve",checks,true),"23505");
 await deny(rehearsePilot(publisher,d.id,"PUBLISH"));
 await db.query("update eger_private.staff set duty='publisher' where actor=$1",[reviewer]);
 await deny(rehearsePilot(reviewer,d.id));
 await db.query("update eger_private.staff set duty='reviewer' where actor=$1",[reviewer]);
 await db.query("update eger_private.staff set duty='publisher' where actor=$1",[other]);
 await deny(rehearsePilot(other,d.id)); // prior draft author, even though role changed.
 await db.query("update eger_private.staff set duty='editor' where actor=$1",[other]);
 await db.query("delete from eger_private.staff where actor=$1",[reviewer]);
 await deny(rehearsePilot(publisher,d.id));
 await db.query("insert into eger_private.staff values($1,'reviewer')",[reviewer]);
 await rehearsePilot(publisher,d.id);
 const finished=await latestPilot();
 assert.equal(finished.state,"rehearsed");
 for(const key of ["admission","aid","tuition","food","fees","travel","sat","english"]) assert.equal(finished.dispositions[key].disposition,"withheld");
 assert.equal(finished.dispositions.housing.disposition,"candidate_only");
 await deny(rehearsePilot(publisher,d.id),"23505");
 await deny(request(reviewer,"update eger_private.pilot_reviews set reason='tampered'"));
 await deny(request(publisher,"delete from eger_private.pilot_rehearsals"));
 await deny(db.exec("update eger_private.pilot_reviews set reason='tampered'"));
 await deny(db.exec("delete from eger_private.pilot_drafts where college='qa-pilot'"));
 await count(alice,"select * from eger_private.pilot_reviews",0);
 await count(other,"select * from eger_private.pilot_reviews where draft=$1",0,[d.id]);
 await deny(request(null,"select * from eger_private.pilot_reviews"));
 await deny(request(null,"select * from eger_private.pilot_rehearsals"));
 assert.deepEqual(await publicState(),before);
 assert.deepEqual((await db.query("select * from eger_private.catalog_revisions order by college,cycle,version")).rows,historyBefore.rows);
});
test("pilot stale approved revision cannot rehearse and fixture gate cannot approve real identities",async()=>{
 const f=pilotFixture("relative_offer",10);await pilotSubmit(editor,f);
 const d=await latestPilot();await reviewPilot(reviewer,d.id,"approve",checksFor(d),true);
 await pilotSubmit(editor,pilotFixture("override",11));
 await deny(rehearsePilot(publisher,d.id),"23505");
 const real=pilotFixture("relative_offer",1,"harvard");
 real.name="Harvard University";
 for(const c of real.source_claims){c.sources=["https://college.harvard.edu/synthetic-qa-never-publish"];c.detail="Synthetic test-only placeholder, not an official claim";}
 const [realId]=await pilotSubmit(editor,real);
 const realDraft=(await pilotQueue(reviewer)).find(d=>d.id===realId.id);
 assert.equal(realDraft.can_review,false);
 await deny(reviewPilot(reviewer,realDraft.id,"approve",checksFor(realDraft),true));
 await deny(rehearsePilot(publisher,realDraft.id));
 const fresh=await latestPilot();
 await db.exec("delete from eger_private.pilot_fixture_enabled");
 await deny(reviewPilot(reviewer,fresh.id,"approve",checksFor(fresh),true));
 await deny(rehearsePilot(publisher,d.id));
 await db.exec("insert into eger_private.pilot_fixture_enabled values(true)");
 await deny(request(editor,"select public.eger_staff_submit('qa-pilot','Fall 2027','QA','https://qa.invalid/legacy','Fake legacy evidence',current_date)"),"23514");
 await deny(request(editor,"select public.eger_staff_submit('harvard','Fall 2027','QA','https://qa.invalid/legacy','Fake legacy evidence',current_date)"),"23514");
 for(const action of ["approve","return","publish"]) await deny(decide(action==="publish"?publisher:reviewer,fresh.id,action,true,true,"No legacy bridge"));
 await count(null,"select * from public.eger_catalog where college in ('harvard','qa-pilot')",0);
});
test("pilot stale evidence and a revoked provider session fail closed",async()=>{
 const stale=pilotFixture("relative_offer",12);
 const day=new Date(Date.now()-91*86400000).toISOString().slice(0,10);
 stale.source_claims.forEach(c=>c.checked_on=day);
 // Simulate an already-imported old revision via the trusted test harness only.
 const stored=await db.transaction(async tx=>{
  await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:editor,aal:"aal2"})]);
  return (await tx.query("insert into eger_private.pilot_drafts(college,cycle,display_name,round,revision,claims,checked_on) values('qa-pilot','Fall 2027','Synthetic Pilot Evidence 12','RD',12,$1,$2) returning id",[JSON.stringify(stale.source_claims),day])).rows[0].id;
 });
 const past=await latestPilot();
 assert.equal(past.id,stored);
 await deny(reviewPilot(reviewer,stored,"approve",checksFor(past),true),"23514");
 await reviewPilot(reviewer,stored,"return",{},false,"Stale evidence requires a new check");
 await pilotSubmit(editor,pilotFixture("override",13));
 const current=await latestPilot();
 await db.query("delete from auth.sessions where id=$1",[pilotSessions.get(reviewer)]);
 await deny(reviewPilot(reviewer,current.id,"approve",checksFor(current),true));
 await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[pilotSessions.get(reviewer),reviewer]);
 assert.equal((await latestPilot()).state,"pending");
});

// The harness alone issues fixture permits. Application calls run with user grants.
const act = async (person,d,operation="inspect",expected=null,decisions={},aal="aal2",sid=pilotSessions.get(person))=>
 (await request(person,"select public.eger_staff_editorial($1,$2,$3,$4,$5) as result",
 [d.id,operation,expected,JSON.stringify(decisions),"Synthetic decision"],aal,{session_id:sid}))[0].result;
const permit=(d,scope="fixture",r=reviewer,p=publisher)=>db.query(
 "insert into eger_private.editorial_permit(draft,scope,editor,reviewer,publisher,fields,expires_at) values($1,$2,$3,$4,$5,array['housing','aid','admission'],now()+interval '1 day')",
 [d.id,scope,editor,r,p]);
const fixtureSwitch="insert into eger_private.editorial_switch values ('fixture',now()+interval '2 days')";
const vote=d=>Object.fromEntries(d.claims.map(c=>[c.key,c.key==="housing"?"verify":"withhold"]));
const advance=async(actor,d,op,fields={})=>act(actor,d,op,(await act(actor,d)).fingerprint,fields);
const nextDraft=async revision=>{
 await pilotSubmit(editor,pilotFixture("conflict",revision));
 return latestPilot();
};
test("editorial access requires the matching revision, gate and three independent enrolled people",async()=>{
 const d=await nextDraft(14);
 for(const id of pilotActors)await db.query("insert into eger_private.editorial_identity values($1,$1)",[id]);
 await deny(db.query("insert into eger_private.editorial_identity values($1,$2)",[alice,reviewer]),"23505");
 await deny(permit(d));
 await db.exec(fixtureSwitch);
 await deny(permit(d,"real"));
 await deny(permit(d,"fixture",editor));
 await deny(permit(d,"fixture",reviewer,reviewer));
 await deny(act(reviewer,d));
 for(const table of ["identity","switch","permit","events","revoked"]){
  await deny(request(publisher,"select * from eger_private.editorial_"+table));
  await deny(request(editor,"delete from eger_private.editorial_"+table));
 }
 await deny(request(publisher,"insert into eger_private.editorial_switch values ('real',now())"));
 await deny(request(editor,"insert into eger_private.editorial_events default values"));
 await permit(d);
 for(const who of [null,alice,other])await deny(act(who,d));
 await deny(act(editor,d,"inspect",null,{},"aal1"));
 await deny(act(editor,d,"inspect",null,{},"aal2",pilotSessions.get(reviewer)));
 await db.query("update auth.sessions set not_after=now() where id=$1",[pilotSessions.get(editor)]);
 await deny(act(editor,d));
 await db.query("update auth.sessions set not_after=null where id=$1",[pilotSessions.get(editor)]);
 await deny(advance(reviewer,d,"confirm"));
 await deny(advance(publisher,d,"authorize"));
 await deny(act(editor,d,"confirm","bad"),"23505");
 const saved=await act(editor,d);
 await advance(editor,d,"confirm");
 await deny(act(editor,d,"confirm",saved.fingerprint),"23505");
 await deny(advance(editor,d,"review",vote(d)));
 await deny(advance(reviewer,d,"review",{}),"23514");
 for(const key of ["sat","food","tuition","aid","admission","extra"]){
   await deny(advance(reviewer,d,"review",{...vote(d),[key]:"verify"}),"23514");
 }
 await advance(reviewer,d,"review",vote(d));
 assert.deepEqual((await act(publisher,d)).projection,{});
 await deny(advance(reviewer,d,"authorize"));
 await advance(publisher,d,"authorize");
 assert.deepEqual((await act(reviewer,d)).projection,{housing:12000});
 await deny(advance(editor,d,"withdraw"));
 await advance(publisher,d,"withdraw");
 assert.deepEqual((await act(publisher,d)).projection,{});
 await deny(advance(publisher,d,"authorize"));
 await deny(db.query("delete from eger_private.editorial_events where draft=$1",[d.id]));
 assert.equal((await db.query("select step from eger_private.editorial_events where draft=$1",[d.id])).rows.length,4);
});
test("editorial return, supersession and reviewer removal each invalidate advancement",async()=>{
 const d=await nextDraft(15);
 await permit(d);
 await advance(editor,d,"confirm");
 await advance(reviewer,d,"return");
 await deny(advance(reviewer,d,"review",vote(d)));
 const newer=await nextDraft(16);
 await deny(act(publisher,d),"23505");
 await permit(newer);
 await advance(editor,newer,"confirm");
 await advance(reviewer,newer,"review",vote(newer));
 await db.query("delete from eger_private.staff where actor=$1",[reviewer]);
 await deny(act(publisher,newer));
 await db.query("insert into eger_private.staff values ($1,'reviewer')",[reviewer]);
 await deny(act(publisher,newer));
});
test("prior author, retired scope and expired evidence cannot enter a projection",async()=>{
 const d=await nextDraft(17);
 await db.query("update eger_private.staff set duty='reviewer' where actor=$1",[other]);
 await permit(d,"fixture",other);
 await deny(act(editor,d));
 await db.query("update eger_private.staff set duty='editor' where actor=$1",[other]);
 const d2=await nextDraft(18);
 await permit(d2);
 await advance(editor,d2,"confirm");
 await db.exec("delete from eger_private.editorial_switch");
 await deny(act(reviewer,d2));
 await db.exec(fixtureSwitch);
 await deny(act(reviewer,d2));
 const f=pilotFixture("conflict",19);
 const day=new Date(Date.now()-91*86400000).toISOString().slice(0,10);
 f.source_claims.forEach(c=>c.checked_on=day);
 await db.transaction(async tx=>{
   await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:editor,aal:"aal2"})]);
   await tx.query("insert into eger_private.pilot_drafts(college,cycle,display_name,round,revision,claims,checked_on) values('qa-pilot','Fall 2027','Synthetic Pilot Evidence 19','RD',19,$1,$2)",[JSON.stringify(f.source_claims),day]);
 });
 const old=await latestPilot();await permit(old);
 await deny(act(editor,old));
 assert.equal((await db.query("select count(*)::int as n from public.eger_catalog where college='qa-pilot'")).rows[0].n,0);
});

test("role revocation applies to existing verified claims", async () => {
  await db.query("delete from eger_private.staff where actor=$1", [publisher]);
  assert.deepEqual(
    await request(publisher, "select public.eger_staff_duty() as role"),
    [{ role: null }],
  );
  assert.deepEqual(
    await request(publisher, "select public.eger_staff_queue() as queue"),
    [{ queue: [] }],
  );
  await deny(
    request(
      publisher,
      "select public.eger_staff_decide($1,'publish',true,true,null)",
      [item],
    ),
  );
});

test("private export includes all own cycles but no other identity", async () => {
  await db.query("insert into public.eger_catalog values ('northfield','Fall 2026','Northfield University','https://northfield.invalid/sample',current_date)");
  const c = uid(7), d=uid(8);
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'eger-qa-c-abcdef1234@example.invalid',now()),($2,'other@example.invalid',now())",[c,d]);
  await request(c, "insert into public.eger_applications(college,cycle,admission_target) values ('northfield','Fall 2026','2026-01-01'),('northfield','Fall 2027','2027-01-10')");
  await request(d, "insert into public.eger_applications(college,cycle,admission_target) values ('northfield','Fall 2027','2027-02-02')");
  await request(c, "insert into public.eger_tasks(college,cycle,track,task,done) values ('northfield','Fall 2026','admission','english',true)");
  const [row] = await request(c, "select public.eger_student_export() as data");
  assert.deepEqual(row.data,{schema_version:1,exam_plans:null,applications:[
    {college:"northfield",cycle:"Fall 2026",admission_target:"2026-01-01",funding_target:null,tasks:[{track:"admission",task:"english",done:true}]},
    {college:"northfield",cycle:"Fall 2027",admission_target:"2027-01-10",funding_target:null,tasks:[]}
  ]});
  await deny(request(null,"select public.eger_student_export()"));
});
test("isolated deletion requires explicit confirmation, same live session and recent password authentication", async () => {
  const c=uid(7), d=uid(8), sessionC=uid(70), sessionD=uid(80);
  await db.query("insert into auth.sessions(id,user_id) values ($1,$2),($3,$4)",[sessionC,c,sessionD,d]);
  const claims={is_anonymous:false,session_id:sessionC,amr:[{method:"password",timestamp:Math.floor(Date.now()/1000)}]};
  const remove=(person,confirm,extra)=>request(person,"select public.eger_delete_synthetic_student($1) as deleted",[confirm],"aal1",extra);
  const yes="DELETE TEST ACCOUNT";
  await deny(remove(c,yes,claims)); // Default disabled, including valid fixture.
  await deny(request(c,"insert into eger_private.synthetic_privacy_enabled values(true)"));
  await db.query("insert into eger_private.synthetic_privacy_enabled values(true)");
  await deny(remove(null,yes,claims));
  await deny(remove(c,"wrong",claims));
  await deny(remove(c,yes,{...claims,is_anonymous:true}));
  await deny(remove(c,yes,{...claims,session_id:sessionD}));
  await deny(remove(c,yes,{...claims,session_id:uid(99)}));
  await deny(remove(c,yes,{...claims,amr:[{method:"otp",timestamp:claims.amr[0].timestamp}]}));
  await deny(remove(c,yes,{...claims,amr:[{method:"password",timestamp:claims.amr[0].timestamp-60}]}));
  await deny(remove(d,yes,{...claims,session_id:sessionD}));
  assert.deepEqual(await remove(c,yes,claims),[{deleted:true}]);
  await count(c,plans,0);
  await count(c,tasks,0);
  await count(d,plans,1);
  await deny(request(c,"insert into public.eger_applications(college,cycle) values ('northfield','Fall 2027')"),"23503");
  const gone = await db.query("select id from auth.sessions where user_id=$1",[c]);
  assert.equal(gone.rows.length,0);
  await deny(remove(c,yes,claims));
});

test("shared exam plans enforce identity, live sessions, bounds, export and cascade",async()=>{
 const u=uid(901),v=uid(902),sid=uid(903),second=uid(904);
 await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'eger-qa-a-0123456789@example.invalid',now()),($2,'eger-qa-b-0123456789@example.invalid',now())",[u,v]);
 await db.query("insert into auth.sessions(id,user_id) values ($1,$2),($3,$4)",[sid,u,second,v]);
 await db.exec("insert into eger_private.pilot_fixture_enabled values(true) on conflict do nothing");
 const run=(sql,id=u,session_id=sid)=>request(id,sql,[],"aal1",{is_anonymous:false,session_id});
 const save="select eger_save_exam('sat',null,180,'verify','2027-01-05',false)";
 const read="select exam,minutes from eger_exam_plans";
 await deny(request(null,read));await deny(run(save,u,second));await deny(run(save,editor,sid));
 await run(save); await run(save.replace("180","90"));
 assert.deepEqual(await run(read),[{exam:"sat",minutes:90}]);
 assert.deepEqual(await run(read,v,second),[]);
 assert.deepEqual(await run("delete from eger_exam_plans returning exam",v,second),[]);
 await deny(run("update eger_exam_plans set owner_id=auth.uid()"));
 for(const q of [save.replace("180","601"),save.replace("sat","mock"),save.replace("verify","free text"),save.replace("2027","2036")])await deny(run(q),"23514");
 const [snapshot]=await run("select eger_student_export() as data");
 assert.equal(snapshot.data.exam_plans.length,1);
 await db.exec("delete from eger_private.pilot_fixture_enabled");
 assert.equal((await run("select eger_student_export() as data"))[0].data.exam_plans,null);
 await db.exec("insert into eger_private.pilot_fixture_enabled values(true)");
 assert.ok(!("owner_id" in snapshot.data.exam_plans[0]));
 await db.query("insert into eger_private.staff values ($1,'editor')",[u]);
 assert.deepEqual(await run(read),[]);
 await db.query("delete from eger_private.staff where actor=$1",[u]);
 await db.query("delete from auth.sessions where id=$1",[sid]);
 assert.deepEqual(await run(read),[]);await deny(run(save));
 await db.query("delete from auth.users where id in ($1,$2)",[u,v]);
 assert.deepEqual((await db.query(read)).rows,[]);
});

test("CLI catalog seeds pass real evidence constraints in a rolled back transaction",async()=>{
 const script=readFileSync("tests/ci-supabase.sh","utf8");
 const seeds=[...script.matchAll(/db query "(insert into public\.eger_catalog [^"]+|update public\.eger_catalog [^"]+)"/g)].map(m=>m[1]);
 assert.equal(seeds.length,5);
 await db.exec("begin");
 try {
 for(const sql of seeds)await db.query(sql);
 const {rows}=await db.query("select college,facts from eger_catalog where college in ('pine-junction','harbor') and cycle='Fall 2027' order by college");
 assert.equal(rows[0].facts.sat.value,"required");
 assert.equal(rows[1].facts.aid_eligibility.value,"may-apply");
 }finally{await db.exec("rollback")}
 assert.deepEqual((await db.query("select college from eger_catalog where college='pine-junction'")).rows,[]);
});
