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
