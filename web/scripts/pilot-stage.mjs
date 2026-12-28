// Local operator tool: stages a private research packet into disposable PGlite; never calls the network.
// The only persisted product is an explicitly named private JSON queue, not a seed or public catalog.
import { readFile, readdir, writeFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";

import { readiness } from "../src/domain/readiness.ts";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const checked = "2026-12-25"; // Original source date, not automatically refreshed by import.
function prepare(r, replacements) {
  assert.equal(r.review_status, "prepared_not_independently_reviewed");
  assert.equal(r.publication_allowed, false);
  assert.equal(r.cost.import_allowed, false);
  assert.equal(r.intake, "Fall 2027");
  const claim = (key, kind, detail, source, extra={}) => {
    assert.equal(typeof detail,"string");
    assert.ok(detail.trim().length>=3 && detail.length<=800, key+" detail length");
    assert.equal(typeof source,"string");
    return {key,kind,detail,sources:[source],checked_on:checked,...extra};
  };
  const note = q=>[q.value,q.note,q.reason].filter(v=>v!==null && v!==undefined && v!=="").join("; ");
  const items=[];
  const a=r.admission, b=r.aid;
  // Never silently discard a known closing time that this review slice cannot represent.
  assert.ok(r.clock?.basis==="applicant_local" || r.clock?.value===null,"Unsupported admission clock; preserve in research until modeled");
  assert.equal(r.aid_clock?.value,null,"Unsupported aid clock; preserve in research until modeled");
  if(r.clock?.basis==="applicant_local") items.push(claim("admission","applicant_local",note(a),a.source,{date:a.value,time:r.clock.time}));
  else if(a.value) items.push(claim("admission","calendar",note(a),a.source,{date:a.value}));
  else items.push(claim("admission","unknown",note(a),a.source));
  if(b.value) items.push(claim("aid","calendar",note(b),b.source,{date:b.value}));
  else items.push(claim("aid","unknown",note(b),b.source));
  for(const key of ["sat","english","aid_route","aid_eligibility","coverage","aid_process"]){
    const q=r[key];
    items.push(claim(key,q.value==null?"unknown":"note",note(q),q.source));
  }
  const c=r.cost;
  for(const key of ["tuition","housing","food","fees","travel"]){
    const amount=key==="fees"?c.mandatory_fees:c[key];
    if(typeof amount==="number" && ["2026-27","2027-28"].includes(c.academic_year))
      items.push(claim(key,c.academic_year==="2026-27"?"historical_cost":"current_cost",
        "USD gross annual amount, "+c.academic_year+". "+(c.note??"Source notes unavailable."),c.source,{year:c.academic_year,amount}));
    else items.push(claim(key,"unknown", (amount && typeof amount==="object"?"General range USD "+amount.min+"–"+amount.max+"; not a student-specific estimate. ":"No verified point amount. ")+(c.note??"Source notes unavailable."),c.source));
  }
  if(r.notes?.length) items.push(claim("conditions","note",r.notes.join(" "),a.source));
  for(const [key,value] of Object.entries(replacements??{})){
    const idx=items.findIndex(item=>item.key===key);
    assert.ok(idx>=0 && value.key===key,"Unrecognized source recheck override");
    items[idx]=value;
  }
  return {college_id:r.id,intake:r.intake,name:r.name,application_round:r.round.startsWith("International")?"international-fall":r.round,revision_number:1,source_claims:items};
}
const [input,review,output,corrections,...extra]=process.argv.slice(2);
assert.ok(input&&review&&output&&!extra.length&&isAbsolute(input)&&isAbsolute(review)&&isAbsolute(output),"Supply absolute private input, source-recheck overrides and new output paths.");
const sourcePath=await realpath(input), reviewPath=await realpath(review), destParent=await realpath(dirname(output)), dst=resolve(destParent,output.split(/[\\/]/).pop());
const repo=await realpath(resolve(root,".."));
const outside=p=>{const rel=relative(repo,p);return rel===".."||rel.startsWith(".."+(process.platform==="win32"?"\\":"/"))||isAbsolute(rel)};
assert.ok(outside(sourcePath)&&outside(reviewPath)&&outside(dst)&&sourcePath!==dst&&reviewPath!==dst,"Private research may not be put in the Git checkout.");
const raw=await readFile(sourcePath,"utf8");
assert.ok(Buffer.byteLength(raw)<=150000);
const inputPacket=JSON.parse(raw);
assert.equal(inputPacket.research_date,checked);
assert.equal(inputPacket.intake,"Fall 2027");
assert.equal(inputPacket.records.length,10);
const reviewRaw=await readFile(reviewPath,"utf8");
assert.ok(Buffer.byteLength(reviewRaw)<=40000);
const overrides=JSON.parse(reviewRaw);
assert.ok(overrides && !Array.isArray(overrides) && Object.keys(overrides).every(id=>inputPacket.records.some(r=>r.id===id)));
const records=inputPacket.records.map(r=>prepare(r,overrides[r.id]));
assert.equal(new Set(records.map(r=>r.college_id)).size,10);
// Optional second revision. Retain both in the disposable review history.
if (corrections !== undefined) {
  assert.ok(isAbsolute(corrections) && outside(await realpath(corrections)));
  const delta = await readFile(corrections, "utf8");
  assert.ok(Buffer.byteLength(delta) <= 40000);
  const patch = JSON.parse(delta);
  assert.ok(patch && typeof patch === "object" && !Array.isArray(patch));
  for (const id of Object.keys(patch)) {
    const previous = records.find(r => r.college_id === id);
    assert.ok(previous && patch[id] && !Array.isArray(patch[id]) && Object.keys(patch[id]).length);
    const updated = prepare(inputPacket.records.find(r => r.id === id), {...overrides[id], ...patch[id]});
    assert.ok(JSON.stringify(updated.source_claims) !== JSON.stringify(previous.source_claims));
    records.push({...updated,revision_number:2});
  }
}
const db=new PGlite();
try{
  await db.exec(await readFile(resolve(root,"tests/claims.sql"),"utf8"));
  for(const n of (await readdir(resolve(root,"supabase/migrations"))).filter(n=>n.endsWith(".sql")).sort())
    await db.exec(await readFile(resolve(root,"supabase/migrations",n),"utf8"));
  const editor="00000000-0000-4000-8000-000000000003",reviewer="00000000-0000-4000-8000-000000000004";
  await db.query("insert into eger_private.staff values ($1,'editor'),($2,'reviewer')",[editor,reviewer]);
  const request=(id,query,args=[])=>db.transaction(async tx=>{
    await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:id,aal:"aal2"})]);
    await tx.exec("set local role "+(id?"authenticated":"anon"));
    return (await tx.query(query,args)).rows;
  });
  for(const r of records) await request(editor,"select public.eger_staff_pilot_submit($1,$2,$3,$4,$5,$6)",[
    r.college_id,r.intake,r.name,r.application_round,r.revision_number,JSON.stringify(r.source_claims)]);
  const [{queue:history}]=await request(reviewer,"select public.eger_staff_pilot_queue() as queue");
  assert.equal(history.length,records.length);
  // Keep the original source packet regression guards, even after new revisions.
  const first = history.filter(r => r.revision === 1);
  assert.equal(first.filter(r=>r.claims.some(c=>c.kind==="conflict")).length,1);
  assert.equal(first.filter(r=>r.claims.some(c=>c.kind==="relative_offer")).length,1);
  const queue = history.filter(r => r.latest);
  assert.equal(new Set(queue.map(r => r.college)).size,10);
  assert.equal(queue.length,10);
  const asOf = (await db.query("select current_date::text as day")).rows[0].day;
  for (const row of history) {
    assert.ok(row.state === "pending" && !row.can_review && !row.can_rehearse && !row.claim_checks && !row.dispositions);
    row.summary = readiness(row,asOf);
  }
  assert.equal((await request("00000000-0000-4000-8000-000000000001","select public.eger_staff_pilot_queue() as queue"))[0].queue.length,0);
  assert.equal((await request(null,"select count(*)::int as n from public.eger_catalog"))[0].n,0);
  await writeFile(dst,JSON.stringify({status:"PRIVATE STAGED DRAFTS - no approval, publication or reminder authority",source_checked:checked,asOf,staging_runtime:"disposable PGlite with real project migrations and synthetic editor/reviewer roles",queue,prior:history.filter(r=>!r.latest)},null,2),{encoding:"utf8",flag:"wx",mode:0o600});
  console.log("PASS: 10 private drafts staged under editor; reviewer sees 10 latest; student sees 0; public catalog contains 0.");
}finally{await db.close();}
