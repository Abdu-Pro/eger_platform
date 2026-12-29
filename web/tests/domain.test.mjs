import test from "node:test";
import assert from "node:assert/strict";
import {
  colleges,
  criteria,
  filter,
  pair,
  toggle,
} from "../src/domain/catalog.ts";
test("all seven criteria have a state", () => {
  for (const c of colleges) {
    assert.equal(c.facts.length, criteria.length);
    assert.ok(c.facts.every((f) => f.state && f.text));
  }
});
test("unknown is distinct from absent or excluded", () => {
  assert.deepEqual(
    filter("", "unknown").map((x) => x.id),
    ["meadow"],
  );
  assert.equal(filter("cedar", "known").length, 0);
  assert.equal(filter(" DATA ", "")[0].id, "harbor");
  assert.deepEqual(filter("ZZZ", ""), []);
});
test("two to four eligible records in selection order", () => {
  const ids = ["northfield", "harbor"];
  assert.deepEqual(toggle(ids, "cedar", 2), ids);
  assert.equal(pair(ids).length, 2);
  for(const n of [3,4]){
    const order=colleges.slice(0,n).reverse();
    assert.deepEqual(pair(order.map(c=>c.id)),order);
  }
  for(const flags of [{stale:true},{withdrawn:true},{cycle:"Other"}]){
    assert.deepEqual(pair(ids,[{...colleges[0],publication:{cycle,...flags}},colleges[1]]),[]);
  }
  for (const bad of [
    [],
    ["northfield"],
    ["harbor", "harbor"],
    ["cedar", "invalid"],
    colleges.map(c=>c.id),
  ])
    assert.deepEqual(pair(bad), []);
});
test("shortlist removal is reversible", () => {
  const ids = toggle([], "harbor");
  assert.deepEqual(toggle(ids, "harbor"), []);
  assert.deepEqual(toggle(ids, "unknown"), ids);
});
test("reviewed examples stay separate from missing and stale evidence", () => {
  for (const c of colleges)
    for (const v of [
      c.funding,
      ...c.facts,
      ...Object.values(c.coverage ?? {}),
    ]) {
      assert.equal(
        v.evidence.status,
        v.state === "unknown"
          ? "missing"
          : v.state === "stale"
            ? "stale"
            : "reviewed",
      );
      if (v.evidence.status === "missing")
        assert.ok(!("reviewed" in v.evidence));
      else
        assert.equal(
          v.evidence.sourceCycle === "Fall 2027",
          v.state !== "stale",
        );
    }
});
test("full tuition excludes living costs and leaves fees unknown", () => {
  const h = colleges.find((c) => c.id === "harbor");
  assert.equal(h.coverage.Tuition.text, "Full tuition");
  assert.equal(h.coverage["Living costs"].text, "Excluded");
  assert.equal(h.coverage.Travel.text, "Excluded");
  assert.equal(h.coverage.Fees.state, "unknown");
  assert.equal(h.facts[6].state, "unknown");
});
test("deadline precision and order come from separate sample calendars", () => {
  const [n, h, m, c] = colleges;
  assert.match(n.facts[2].text, /15 Jan 2027 .*23:59 ET/);
  assert.match(n.facts[3].text, /05 Jan 2027 .*17:00 ET/);
  assert.equal(h.facts[2].state, "unknown");
  assert.match(h.facts[3].text, /20 Feb/);
  for (const item of [m, c])
    assert.doesNotMatch(item.facts[2].text, /\d:\d|ET|UTC/);
});
test("missing evidence and award exclusions remain distinct", () => {
  const [, , m, c] = colleges;
  assert.equal(m.coverage, null);
  assert.equal(m.facts[6].state, "unknown");
  assert.equal(c.funding.state, "none");
  assert.equal(c.facts[6].state, "ineligible");
  assert.equal(c.facts[3].state, "none");
});
import { cycle } from "../src/domain/catalog.ts";
import {
  update,
  summary,
  tasksFor,
  validTarget,
  targetNote,
} from "../src/domain/planner.ts";
const start = { kind: "start", cycle, id: "northfield" };
const initial = update([], start);
test("applications are unique and require a supported college and cycle", () => {
  assert.equal(update(initial, start), initial);
  assert.equal(update(initial, { ...start, cycle: "Other" }), initial);
  assert.equal(update(initial, { ...start, id: "unlisted" }), initial);
  assert.deepEqual(update([], { ...start, kind: "toggle", task: "sat" }), []);
});
test("tasks are reversible and scoped to one application", () => {
  let plans = update(initial, { ...start, id: "harbor" });
  const toggle = { ...start, kind: "toggle", task: "english" };
  plans = update(plans, toggle);
  assert.equal(summary(colleges[0], plans[0]).status, "In progress");
  assert.equal(summary(colleges[1], plans[1]).count, 0);
  assert.equal(update(plans, { ...toggle, task: "invalid" }), plans);
  assert.equal(summary(colleges[0], update(plans, toggle)[0]).status, "Draft");
  assert.deepEqual(initial[0].completed, []);
});
test("checklists adapt to unavailable funding without treating unknown as ineligible", () => {
  assert.equal(tasksFor(colleges[2], "funding").length, 3);
  assert.equal(tasksFor(colleges[3], "funding").length, 1);
  for (const c of colleges) {
    const key = { id: c.id, cycle };
    let plans = update([], { ...key, kind: "start" });
    for (const task of [...tasksFor(c, "admission"), ...tasksFor(c, "funding")])
      plans = update(plans, { ...key, kind: "toggle", task: task.key });
    assert.equal(summary(c, plans[0]).status, "Checklist complete");
  }
});
test("target editing leaves source dates and the other track intact", () => {
  const action = {
    ...start,
    kind: "date",
    track: "funding",
    date: "2027-01-06",
  };
  const plans = update(initial, action);
  assert.deepEqual(plans[0].targets, { admission: "", funding: action.date });
  assert.equal(colleges[0].facts[3].dateISO, "2027-01-05");
  assert.equal(update(plans, { ...action, date: "2027-02-29" }), plans);
  assert.ok(validTarget("2028-02-29"));
  assert.deepEqual(update(plans, { ...action, date: "" }), initial);
});
test("deadline advice preserves unknowns and calendar precision", () => {
  assert.match(targetNote("2027-01-06", colleges[0].facts[3]), /after/);
  assert.match(targetNote("2027-03-12", colleges[2].facts[2]), /Same day/);
  assert.match(targetNote("2027-03-12", colleges[2].facts[3]), /unknown/);
  assert.match(targetNote("", colleges[3].facts[3]), /No award/);
});
test("removing and recreating never restores deleted progress", () => {
  const changed = update(initial, { ...start, kind: "toggle", task: "sat" });
  const removed = update(changed, { ...start, kind: "remove" });
  assert.deepEqual(removed, []);
  assert.deepEqual(update(removed, start), initial);
});

test("published date-only facts preserve provenance and expire after 90 days", async()=>{
  const {publishedCollege}=await import("../src/domain/published.ts");
  const row={college:"qa-test",cycle:"Fall 2027",display_name:"QA Test",source:"https://qa.invalid/catalog",checked_on:"2026-12-25",admission_date:"2027-02-12",admission_source:"https://qa.invalid/admission",aid_date:null,aid_source:null,version:1,withdrawn:false};
  const fresh=publishedCollege(row,"2026-12-25");
  assert.equal(fresh.facts[2].dateISO,"2027-02-12");
  assert.equal(fresh.facts[2].evidence.source,row.admission_source);
  assert.equal(fresh.facts[3].state,"unknown");
  assert.equal(fresh.funding.state,"unknown");
  const stale=publishedCollege(row,"2027-03-26");
  assert.equal(stale.facts[2].state,"stale");
  assert.equal(stale.facts[2].dateISO,undefined);
});

test("withdrawn facts cannot become active deadlines",async()=>{
  const {publishedCollege}=await import("../src/domain/published.ts");
  const row={college:"qa-test",cycle:"Fall 2027",display_name:"QA Test",source:"https://qa.invalid/catalog",checked_on:"2026-12-25",admission_date:"2027-02-12",admission_source:"https://qa.invalid/admission",aid_date:null,aid_source:null,version:3,withdrawn:true};
  const item=publishedCollege(row,"2026-12-25");
  assert.equal(item.publication.withdrawn,true);
  assert.equal(item.publication.version,3);
  assert.equal(item.facts[2].state,"unknown");
  assert.equal(item.facts[2].dateISO,undefined);
});

test("precise US closing times resolve DST and EAT without guessing ambiguous times",async()=>{
  const {closingInstant,eatLabel}=await import("../src/domain/evidence.ts");
  assert.equal(eatLabel(closingInstant("2027-01-15","23:59","America/New_York")),"2027-01-16 07:59 EAT");
  assert.equal(eatLabel(closingInstant("2027-07-15","23:59","America/New_York")),"2027-07-16 06:59 EAT");
  assert.equal(closingInstant("2027-03-14","02:30","America/New_York"),null);
  assert.equal(closingInstant("2027-11-07","01:30","America/New_York"),null);
  assert.equal(closingInstant("2027-01-15","23:59","EST"),null);
});
test("published comprehensive facts distinguish costs, aid route, eligibility, coverage and stale clocks",async()=>{
  const {publishedCollege}=await import("../src/domain/published.ts");
  const f=(value,checked_on="2026-12-25")=>({value,source:"https://qa.invalid/facts",checked_on});
  const row={college:"qa-evidence",cycle:"Fall 2027",display_name:"QA Evidence",source:"https://qa.invalid/catalog",checked_on:"2026-12-25",admission_date:"2027-01-15",admission_source:"https://qa.invalid/admission",aid_date:"2027-01-05",aid_source:"https://qa.invalid/aid",version:1,withdrawn:false,facts:{tuition:f("28000"),aid_route:f("merit-based"),aid_eligibility:f("conditional"),cover_tuition:f("full"),cover_travel:f("excluded"),sat:f("optional"),english:f("waiver-possible"),admission_clock:{...f("23:59"),zone:"America/New_York"},aid_clock:{...f("17:00","2026-09-26"),zone:"America/New_York"}}};
  const college=publishedCollege(row,"2026-12-26");
  assert.equal(college.facts[0].text,"$28,000.00 USD / year");
  assert.equal(college.facts[1].state,"unknown");
  assert.equal(college.coverage.Tuition.text,"Full coverage of this category");
  assert.equal(college.coverage.Travel.text,"Excluded from this aid route");
  assert.equal(college.coverage.Fees.state,"unknown");
  assert.equal(college.facts[6].text,"Conditional eligibility; confirm the requirements");
  assert.match(college.facts[2].text,/2027-01-16 07:59 EAT/);
  assert.equal(college.facts[2].localTargetDate,"2027-01-16");
  const {targetNote}=await import("../src/domain/planner.ts");
  assert.match(targetNote("2027-01-16",college.facts[2]),/Same Ethiopian calendar day/);
  assert.equal(college.facts[2].clockEvidence.status,"reviewed");
  assert.match(college.facts[3].text,/date only/);
  assert.equal(college.facts[3].clockEvidence.status,"stale");
  const withdrawn=publishedCollege({...row,withdrawn:true},"2026-12-26");
  assert.equal(withdrawn.facts[0].state,"unknown");
  assert.equal(withdrawn.coverage.Tuition.state,"unknown");
});

import {registration,receipt,parsePlan,schedule,todayEAT} from "../src/domain/exams.ts";
test("Ethiopia registration conversions use US daylight saving and roll over",()=>{
 assert.equal(registration("2027-02-19"),"2027-02-20 07:59 EAT");
 assert.equal(registration("2027-04-16"),"2027-04-17 06:59 EAT");
 assert.equal(todayEAT(new Date("2027-01-01T21:00:00Z")),"2027-01-02");
});
test("test release never substitutes for a college receipt rule",()=>{
 assert.match(receipt("2027-03-19"),/unknown/);
 assert.match(receipt("2027-03-19","2027-01-15"),/conflict/);
 assert.match(receipt("2027-03-19","2027-04-15"),/cannot confirm/);
});
test("absence, impossible targets and empty budgets require verification",()=>{
 for(const d of [null,"2026-12-31","2027-01-01","2027-02-29"])assert.deepEqual(schedule(d,180,"2027-01-01",false).sessions,[]);
 for(const n of [0,601,1.5])assert.deepEqual(schedule("2027-02-01",n,"2027-01-01",false).sessions,[]);
});
test("short, medium and spaced plans conserve every minute",()=>{
 for(const day of ["08","09","22","23"])for(let n=1;n<=600;n++)for(const verified of [true,false]){
 const s=schedule("2027-01-"+day,n,"2027-01-01",verified);
 assert.equal(s.sessions.reduce((sum,[,m])=>sum+m,0),n);
 assert.match(s.note,day==="08"?/short/:day==="23"?/Space/:/baseline/);
 }
 assert.deepEqual(schedule("2027-02-01",180,"2027-01-01",false).sessions.map(x=>x[1]),[30,45,45,60]);
});
test("closed exam inputs reject identity, score, duplicate, invalid and out of range fields",()=>{
 const valid={exam:"sat",minutes:"180",target:"",step:"verify",due:"2027-01-01",done:"no"};
 for(const exam of ["sat","toefl","ielts","det"])assert.equal(parsePlan(new URLSearchParams({...valid,exam})).exam,exam);
 for(const change of [{owner_id:"x"},{score:"1"},{exam:"constructor"},{minutes:"1e2"},{minutes:"601"},{target:"2027-02-29"},{due:""},{step:"note"},{done:"true"}])assert.equal(parsePlan(new URLSearchParams({...valid,...change})),null);
 const duplicate=new URLSearchParams(valid);duplicate.append("exam","det");assert.equal(parsePlan(duplicate),null);
});
test("fictional Pine Junction and Harbor keep separate claims and dates",()=>{
 const pine=colleges.find(x=>x.id==="pine-junction");
 assert.deepEqual(pine.facts.slice(2,4).map(f=>f.dateISO),["2027-01-15","2027-01-05"]);
 assert.match(pine.facts[4].text,/optional/);assert.match(pine.facts[6].text,/may apply/);
 assert.equal(colleges[1].facts[4].text,"Required");assert.equal(colleges[1].facts[5].state,"unknown");
 assert.equal(colleges[0].facts[6].state,"unknown");
});

import { readiness } from "../src/domain/readiness.ts";
import { pilotFixture } from "./pilot-fixture.mjs";

const readinessToday = "2026-12-29";
function readinessInput(kind = "relative_offer", changes = {}) {
  const claims = pilotFixture(kind).source_claims.map((c) => ({ ...c, checked_on: readinessToday }));
  return { college: "qa-pilot", latest: true, fresh: true, state: "pending", claims, ...changes };
}

test("readiness summarizes pending synthetic evidence", () => {
  const result = readiness(readinessInput(), readinessToday);
  assert.deepEqual(result.holds, []);
  assert.equal(result.fresh, true);
  assert.equal(result.oldest, readinessToday);
  assert.equal(result.recheck, "2027-03-29");
  assert.deepEqual(result.unknown, ["food", "fees", "travel"]);
  assert.deepEqual(result.historical, ["tuition"]);
  assert.match(result.timing[0], /relative/);
  assert.match(result.next, /Pending independent review.*not current/);
});

test("readiness labels synthetic review as rehearsal only", () => {
  const result = readiness(readinessInput("override", { state: "approve" }), readinessToday);
  assert.match(result.next, /rehearsal only/);
  assert.doesNotMatch(result.next, /publishable|approv/i);
});

test("readiness treats 90 days as fresh and day 91 as stale", () => {
  const input = readinessInput();
  assert.equal(readiness(input, "2027-03-29").fresh, true);
  const stale = readiness(input, "2027-03-30");
  assert.equal(stale.fresh, false);
  assert.ok(stale.holds.includes("data expired"));
});

test("readiness holds unsafe revisions and data", () => {
  for (const changes of [{ latest: false }, { fresh: false }, { state: "return" }, { state: "conflict" }]) {
    assert.ok(readiness(readinessInput("relative_offer", changes), readinessToday).holds.length);
  }
  assert.ok(readiness(readinessInput("conflict"), readinessToday).holds.includes("aid conflict"));
  assert.ok(readiness(readinessInput(), "2026-12-28").holds.includes("check date in the future"));
});

test("readiness requires each key once and allows optional conditions", () => {
  const input = readinessInput();
  const extra = { key: "conditions", kind: "note", checked_on: readinessToday };
  assert.deepEqual(readiness({ ...input, claims: [...input.claims, extra] }, readinessToday).holds, []);
  assert.ok(readiness({ ...input, claims: input.claims.slice(1) }, readinessToday).holds.length);
  assert.ok(readiness({ ...input, claims: [...input.claims, input.claims[0]] }, readinessToday).holds.length);
});

test("readiness fails closed on impossible or malformed days", () => {
  const input = readinessInput();
  for (const bad of ["2026-02-30", "2026-13-01", "2026-1-01", "2026-12-29T00:00:00Z"]) {
    const claims = input.claims.map((c, i) => (i === 0 ? { ...c, date: bad } : c));
    assert.deepEqual(readiness({ ...input, claims }, readinessToday).holds, ["malformed input"]);
    assert.equal(readiness(input, bad).fresh, false);
  }
  assert.equal(readiness({ ...input, claims: [null] }, readinessToday).fresh, false);
});

test("readiness cautions on reached days without inferring closure", () => {
  const input = readinessInput("override");
  assert.deepEqual(readiness(input, "2027-01-04").timing, []);
  assert.equal(readiness(input, "2027-01-05").timing.length, 1);
  const later = readiness(input, "2027-02-02");
  assert.equal(later.timing.length, 2);
  assert.ok(later.timing.every((note) => note.includes("closure not inferred")));
  assert.deepEqual(later.holds, []);
});

test("real identities have no synthetic review or publication path", () => {
  const draft = readinessInput("override", { college: "outside-fixture" });
  assert.match(readiness(draft, readinessToday).next, /Real decisions disabled/);
  for (const state of ["approve", "rehearsed"]) {
    assert.ok(readiness({...draft, state}, readinessToday).holds.includes("invalid real draft status"));
  }
  draft.claims[0].date = "2028-01-01";
  assert.equal(readiness(draft, readinessToday).fresh, false);
});
test("aid process conflicts and unknown English rules stay unresolved", () => {
  const draft = readinessInput();
  draft.claims.find(c => c.key === "aid_process").kind = "conflict";
  draft.claims.find(c => c.key === "english").kind = "unknown";
  const result = readiness(draft, readinessToday);
  assert.ok(result.holds.includes("aid_process conflict"));
  assert.ok(result.holds.includes("english needs verification"));
  assert.ok(result.unknown.includes("english"));
});

import {reading} from "../src/domain/reading.ts";
test("reading exports only the public current projection, never private or stale fields",()=>{
 const now=new Date("2026-12-29T11:00:00Z");
 const row={...colleges[0],name:"Sample\nName",notes:"private-note",publication:{cycle,version:1,checkedOn:"2026-12-01",source:"hidden-source"}};
 const stale={...row,name:"old college",publication:{...row.publication,stale:true}};
 const copy=reading([row,stale,{...row,name:"withdrawn",publication:{...row.publication,withdrawn:true}},colleges[1]],true,now);
 assert.match(copy,/Sample Name/);
 assert.match(copy,/2026-12-30T11:00/);
 assert.doesNotMatch(copy,/private-note|hidden-source|old college|withdrawn|Harbor College/);
 assert.doesNotMatch(reading([row],false,now),/Sample Name/);
 const clock={...row,funding:{...row.funding,text:"old closing time",clockEvidence:{status:"reviewed",sourceCycle:"prior"}}};
 assert.doesNotMatch(reading([clock],true,now),/old closing time/);
 const old={...row,funding:{...row.funding,state:"stale",text:"old award"}};
 assert.doesNotMatch(reading([old],true,now),/old award/);
});

import { runtimeMode } from "../src/domain/runtime-mode.ts";
test("preview runtime requires explicit loopback mode and rejects hosted or ambiguous origins",()=>{
  const local={EGER_MODE:"local-preview"};
  for(const host of ["127.0.0.1:3314","localhost:3000","[::1]:3000"]) assert.equal(runtimeMode(local,host,host),"local-preview");
  for(const host of [null,"evil.invalid","localhost.evil.invalid","localhost,evil.invalid","127.0.0.1@evil.invalid","127.0.0.1:3314:3315"]) assert.equal(runtimeMode(local,host),"closed");
  for(const env of [{},{EGER_MODE:"localpreview"},{EGER_MODE:"hosted-stage"},{...local,NETLIFY:"true"},{...local,STAGE_MODE:"disabled"}]) assert.equal(runtimeMode(env,"127.0.0.1:3314"),"closed");
  assert.equal(runtimeMode(local,"127.0.0.1:3314","public.invalid"),"closed");
  assert.equal(runtimeMode({EGER_MODE:"isolated-ci",GITHUB_ACTIONS:"true"},"127.0.0.1:3314"),"isolated-ci");
  assert.equal(runtimeMode({EGER_MODE:"isolated-ci"},"127.0.0.1:3314"),"closed");
  assert.equal(runtimeMode({EGER_MODE:"isolated-ci",GITHUB_ACTIONS:"true",NETLIFY:"true"},"127.0.0.1:3314"),"closed");
});
