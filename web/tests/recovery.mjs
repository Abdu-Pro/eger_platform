// Disposable synthetic database only. No URL, provider credentials or files are accepted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const uid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const a = uid(1), b = uid(2);
const queryAs = (db, id, sql) => db.transaction(async tx => {
  await tx.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub:id, aal:"aal1"})]);
  await tx.exec(id ? "set local role authenticated" : "set local role anon");
  return (await tx.query(sql)).rows;
});
const count = async (db, table) => (await db.query("select count(*)::int as n from " + table)).rows[0].n;
const owners = "select owner_id from public.eger_applications";
const purge = (db, id) => db.query("delete from auth.users where id=$1", [id]);

test("quarantined restore replays erasure before reopening and retains RLS", async () => {
  const original = new PGlite();
  let snapshot;
  const erasures = new Set();
  try {
    await original.exec(readFileSync("tests/claims.sql","utf8"));
    for (const name of readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")).sort())
      await original.exec(readFileSync("supabase/migrations/"+name,"utf8"));
    await original.exec("insert into public.eger_catalog(college,cycle,display_name,source,checked_on) values ('qa-recovery','Fall 2027','Synthetic recovery','https://qa.invalid/recovery',current_date)");
    for (const id of [a,b]) {
      await queryAs(original,id,"insert into eger_applications(college,cycle) values ('qa-recovery','Fall 2027')");
      await queryAs(original,id,"insert into eger_tasks(college,cycle,track,task) values ('qa-recovery','Fall 2027','admission','english')");
    }
    snapshot = await original.dumpDataDir();
    // The erasure list is deliberately outside the snapshot, in memory only.
    erasures.add(a);
    await purge(original,a);
    assert.equal(await count(original,"eger_applications"),1);
  } finally { await original.close(); }

  const restored = new PGlite({loadDataDir:snapshot});
  try {
    assert.equal(await count(restored,"eger_applications"),2);
    assert.equal(await count(restored,"eger_tasks"),2);
    for (const id of erasures) await purge(restored,id);
    assert.equal(await count(restored,"eger_applications"),1);
    assert.equal(await count(restored,"eger_tasks"),1);
    assert.deepEqual(await queryAs(restored,a,owners),[]);
    assert.deepEqual(await queryAs(restored,b,owners),[{owner_id:b}]);
    assert.deepEqual(await queryAs(restored,b,"select owner_id from eger_tasks"),[{owner_id:b}]);
    await assert.rejects(queryAs(restored,null,owners),{code:"42501"});
    assert.equal(await count(restored,"eger_private.staff"),0);
    assert.equal(await count(restored,"eger_private.pilot_fixture_enabled"),0);
  } finally { await restored.close(); }
});
