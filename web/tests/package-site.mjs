import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
test("repeatable standalone owner gateway, empty static files and disabled-by-default entry point", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "eger-package-"));
  const bundle = (id) =>
    execFileSync(
      process.execPath,
      ["staging/package-site.mjs", join(tmp, id)],
      { encoding: "utf8" },
    );
  assert.equal(bundle("a"), bundle("b"));
  const first = join(tmp, "a");
  assert.deepEqual(readdirSync(first).sort(), [
    "empty",
    "functions",
    "netlify.toml",
  ]);
  assert.deepEqual(readdirSync(join(first, "empty")), []);
  assert.deepEqual(readdirSync(join(first, "functions")), ["gate.mjs"]);
  const file = join(first, "functions", "gate.mjs");
  assert.equal(
    readFileSync(file, "utf8"),
    readFileSync(join(tmp, "b", "functions", "gate.mjs"), "utf8"),
  );
  const { default: gate, config } = await import(pathToFileURL(file).href);
  assert.equal(config.preferStatic, false);
  assert.equal(config.path, "/*");
  assert.deepEqual(config.rateLimit, {
    windowSize: 60,
    windowLimit: 30,
    aggregateBy: ["ip", "domain"],
  });
  for (const path of [
    "/",
    "/login",
    "/.netlify/functions/gate",
    "/api/sample",
    "/stage.css",
  ]) {
    const request = new Request("https://staging.invalid" + path, {
      headers: { host: "staging.invalid" },
    });
    const res = await gate(request, {
      deploy: { published: false, context: "deploy-preview" },
    });
    assert.equal(res.status, 403);
    assert.equal(await res.text(), "");
  }
});
