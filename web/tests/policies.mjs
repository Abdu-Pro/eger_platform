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
function request(person, sql, params = [], aal = "aal2") {
  return db.transaction(async (tx) => {
    const role = person === null ? "anon" : "authenticated";
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: person, aal }),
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
  await deny(request(alice, plan.replace("2027", "2028")), "23503");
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
