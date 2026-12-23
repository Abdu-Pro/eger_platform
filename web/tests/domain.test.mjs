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
test("exactly two distinct existing records", () => {
  const ids = ["northfield", "harbor"];
  assert.deepEqual(toggle(ids, "cedar", 2), ids);
  assert.equal(pair(ids).length, 2);
  for (const bad of [
    [],
    ["northfield"],
    ["harbor", "harbor"],
    ["cedar", "invalid"],
    [...ids, "cedar"],
  ])
    assert.deepEqual(pair(bad), []);
});
test("shortlist removal is reversible", () => {
  const ids = toggle([], "harbor");
  assert.deepEqual(toggle(ids, "harbor"), []);
  assert.deepEqual(toggle(ids, "unknown"), ids);
});
