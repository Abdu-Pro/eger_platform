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
  const {handle: packaged}=await import(pathToFileURL(file).href);
  const {handle: original}=await import("../staging/functions/gate.mjs");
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
  const id="11111111-1111-4111-8111-111111111111", factor="22222222-2222-4222-8222-222222222222", origin="https://synthetic-stage.netlify.app";
  const env={STAGE_MODE:"owner-rehearsal",CONTEXT:"production",STAGE_ORIGIN:origin,STAGE_UID:id,STAGE_FACTOR:factor,STAGE_REF:"z".repeat(20),STAGE_KEY:"sb_publishable_"+"x".repeat(27),STAGE_EMAIL:"eger-test@example.invalid"};
  const send=async (url)=>Response.json(url.endsWith("/user")?{id,email:env.STAGE_EMAIL,email_confirmed_at:"confirmed",is_anonymous:false,factors:[{status:"verified",factor_type:"totp",id:factor}]}:true);
  for(const path of ["/","/stage.css","/api/sample"]){
    const req=()=>new Request(origin+path,{headers:{host:new URL(origin).host,cookie:"__Host-eger-stage=fake.session.test"}});
    const a=await original(req(),env,send),b=await packaged(req(),env,send);
    assert.equal(a.status,200); assert.equal(b.status,a.status); assert.deepEqual([...b.headers],[...a.headers]); assert.equal(await b.text(),await a.text());
  }
});
