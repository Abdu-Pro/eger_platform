import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { handle } from "../staging/functions/gate.mjs";
import { verifyHostedOwner } from "../src/domain/owner-provider.mjs";
const id = "11111111-1111-4111-8111-111111111111",
  factor = "22222222-2222-4222-8222-222222222222";
const origin = "https://synthetic-stage.netlify.app";
const env = {
  STAGE_MODE: "owner-rehearsal",
  CONTEXT: "production",
  STAGE_ORIGIN: origin,
  STAGE_UID: id,
  STAGE_FACTOR: factor,
  STAGE_REF: "z".repeat(20),
  STAGE_KEY: "sb_publishable_" + "x".repeat(27),
  STAGE_EMAIL: "eger-test@example.invalid",
};
const token = "fake.session.test",
  cookie = "__Host-eger-stage=" + token;
const user = {
  id,
  email: env.STAGE_EMAIL,
  email_confirmed_at: "confirmed",
  is_anonymous: false,
  factors: [{ status: "verified", factor_type: "totp", id: factor }],
};
function make(path, headers = {}, body) {
  return new Request(origin + path, {
    headers: {
      host: new URL(origin).host,
      ...(body !== undefined
        ? {
            origin,
            "sec-fetch-site": "same-origin",
            "content-type": "application/x-www-form-urlencoded",
            "content-length": String(body.length),
          }
        : {}),
      ...headers,
    },
    method: body !== undefined ? "POST" : "GET",
    body,
  });
}
async function mock(url, opts) {
  assert.equal(opts.redirect, "error");
  const path = new URL(url).pathname;
  if (path.endsWith("/token"))
    return Response.json({ user, access_token: "test.first.session" });
  if (path.endsWith("/challenge")) return Response.json({ id });
  if (path.endsWith("/verify")) return Response.json({ access_token: token });
  if (path.endsWith("/logout")) return new Response(null, { status: 204 });
  assert.equal(opts.headers.authorization, "Bearer " + token);
  if (path.endsWith("/user")) return Response.json(user);
  assert.deepEqual(JSON.parse(opts.body), {
    expected_user: id,
    expected_factor: factor,
  });
  return Response.json(true);
}
for (const path of [
  "/",
  "/index.html",
  "/stage.css",
  "/api/sample",
  "/api/session",
  "/staff",
  "/_next/static/test",
  "/sample.mjs",
  "/.netlify/functions/gate",
  "/.netlify/images",
  "/offline",
  "/?next=https://example.invalid",
  "/login",
]) {
  test("closed by default " + path, async () => {
    const closed = await handle(make(path, { cookie }), {}, mock);
    assert.equal(closed.status, 403);
    const guest = await handle(make(path), env, mock);
    assert.match(guest.headers.get("cache-control"), /no-store/);
    if (path !== "/login") assert.ok(guest.status >= 300);
    assert.doesNotMatch(
      await guest.text(),
      /Northfield|EGER|Fall 2027|stage.css/,
    );
  });
}
for (const key of Object.keys(env))
  test("missing " + key, async () =>
    assert.equal(
      (await handle(make("/", { cookie }), { ...env, [key]: undefined }, mock))
        .status,
      403,
    ),
  );
for (const [label, send] of Object.entries({
  offline: async () => {
    throw Error("sensitive");
  },
  wrongUser: async () => Response.json({ ...user, id: factor }),
  changedFactor: async () => Response.json({ ...user, factors: [] }),
  revoked: async (url) => Response.json(url.endsWith("/user") ? user : false),
  expired: async () => new Response("", { status: 401 }),
})) {
  test(label, async () => {
    for (const path of ["/", "/stage.css", "/api/sample"]) {
      const res = await handle(make(path, { cookie }), env, send);
      assert.equal(res.status, 403);
      assert.doesNotMatch(await res.text(), /sensitive|Northfield/);
    }
  });
}
test("shared Explore presentation never leaks through unexpected routes or headers", async () => {
  for (const path of ["/colleges", "/student", "/api/unknown", "/_next/image", "/_next/static/chunk.js", "/view.generated.mjs", "/.render/college-row.mjs", "/stage.css/", "/%73tage.css", "/?\u005frsc=probe"]) {
    for (const headers of [{}, {RSC:"1", "x-middleware-subrequest":"proxy"}, {cookie}]) {
      const response=await handle(make(path,headers),env,mock);
      assert.ok(response.status>=400, path);
      assert.doesNotMatch(await response.text(), /college-row|Northfield|Fictional colleges/);
    }
  }
  for (const method of ["HEAD","OPTIONS","PUT","DELETE"]) {
    const request=new Request(origin+"/", {method,headers:{host:new URL(origin).host,cookie}});
    const response=await handle(request,env,mock);
    assert.equal(response.status,405);
    assert.equal(await response.text(),"");
  }
});
test("shared Explore includes each fictional card, source disclosure and no script or external asset", async () => {
  const html=await (await handle(make("/",{cookie}),env,mock)).text();
  assert.equal((html.match(/class="college-row panel"/g)||[]).length,5);
  for (const name of ["Northfield University","Harbor College","Meadow Institute","Cedar Arts College","Pine Junction University"]) assert.ok(html.includes(name));
  assert.match(html,/Admission deadline/); assert.match(html,/Aid deadline/); assert.match(html,/International aid eligibility/); assert.match(html,/Fictional example only/);
  assert.doesNotMatch(html,/<script\b|\sstyle=|\son\w+=|https?:\/\//i);
  const css=await (await handle(make("/stage.css",{cookie}),env,mock)).text();
  assert.match(css,/\.college-row/); assert.doesNotMatch(css,/@import\b|url\s*\(/i);
});
test("reusable hosted owner verifier accepts only authenticated pinned identity", async()=>{
  const passed=await verifyHostedOwner(make("/colleges",{cookie}),env,mock);
  assert.deepEqual(passed,{ok:true,userId:id});
  for(const req of [make("/colleges"),make("/colleges",{cookie:"__Host-eger-stage=bad"}),make("/colleges",{cookie:cookie+"; "+cookie}),make("/colleges",{cookie,host:"other.netlify.app"})]){
    let contacted=false;
    assert.deepEqual(await verifyHostedOwner(req,env,async()=>{contacted=true;throw Error()}),{ok:false}); assert.equal(contacted,false);
  }
  for(const bad of [{...env,STAGE_MODE:"disabled"},{...env,CONTEXT:"deploy-preview"},{...env,STAGE_REF:"wrong"}]) assert.deepEqual(await verifyHostedOwner(make("/colleges",{cookie}),bad,mock),{ok:false});
  for(const send of [async()=>{throw Error("private")},async()=>new Response("",{status:429}),async()=>Response.json({...user,id:factor}),async()=>Response.json({...user,factors:[...user.factors,...user.factors]}),async(url)=>Response.json(url.endsWith("/user")?user:false)]) assert.deepEqual(await verifyHostedOwner(make("/colleges",{cookie}),env,send),{ok:false});
});
const body = "password=synthetic-credential&code=123456";
test("same-origin, exact domain and unique cookie", async () => {
  for (const req of [
    make("/login", { origin: "https://example.invalid" }, body),
    make("/logout", { cookie, "sec-fetch-site": "cross-site" }, ""),
    make("/", { cookie: cookie + "; " + cookie }),
    make("/", { cookie, host: "alternate.netlify.app" }),
    make("/login", {}, body + "&code=111111"),
    make("/login?next=/", {}, body),
  ])
    assert.equal((await handle(req, env, mock)).status, 403);
});
test("login, protected SSR, data, styles, logout", async () => {
  const res = await handle(make("/login", {}, body), env, mock);
  assert.equal(res.status, 303);
  assert.match(
    res.headers.get("set-cookie"),
    /Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=540/,
  );
  for (const path of ["/", "/api/sample", "/stage.css"]) {
    const r = await handle(make(path, { cookie }), env, mock);
    assert.equal(r.status, 200);
    assert.match(
      await r.text(),
      path.endsWith("css") ? /system-ui/ : /Northfield/,
    );
  }
  const out = await handle(make("/logout", { cookie }, ""), env, mock);
  assert.match(out.headers.get("set-cookie"), /Max-Age=0/);
});
test("failed sign-in after request deadline still attempts bounded cleanup", async () => {
  let revoked = false;
  const send = async (url, opts) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/token")) return Response.json({ user, access_token: token });
    if (path.endsWith("/challenge")) {
      await new Promise((resolve) => setTimeout(resolve, 9200));
      throw Error("request deadline elapsed");
    }
    if (path.endsWith("/logout")) {
      assert.equal(opts.signal.aborted, false);
      revoked = true;
      return new Response(null, { status: 204 });
    }
    throw Error("unexpected provider path");
  };
  const denied = await handle(make("/login", {}, body), env, send);
  assert.equal(denied.status, 403);
  assert.equal(revoked, true);
  assert.match(denied.headers.get("set-cookie"), /Max-Age=0/);
});
test("empty install, restricted ACL, session expiry, MFA and revocation", async () => {
  const db = new PGlite();
  const sql = (file) =>
    readFileSync(
      new URL("../staging/" + file + ".sql", import.meta.url),
      "utf8",
    );
  try {
    await db.exec(`create role authenticated;create role anon;create role service_role;
create schema auth;create table auth.users(id uuid);
create table auth.sessions(id uuid,user_id uuid,aal text,created_at timestamptz,not_after timestamptz);
create table auth.mfa_factors(id uuid,user_id uuid,factor_type text,status text);
create function auth.jwt() returns jsonb language sql as $$select current_setting('test.claims',true)::jsonb$$;
create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;`);
    await db.exec(
      sql("session").replace("begin;", () => "begin;\n" + sql("preflight")),
    );
    const checks = await db.exec(sql("verify"));
    assert.equal(checks[2].rows.length, 2);
    for (const row of [...checks[1].rows, ...checks[2].rows])
      assert.ok(Object.values(row).every(Boolean));
    await db.exec(`insert into auth.sessions values ('${id}','${id}','aal2',now(),null);
insert into auth.mfa_factors values ('${factor}','${id}','totp','verified');set role anon;`);
    const active = async () =>
      (
        await db.query(
          `select public.eger_stage_active('${id}','${factor}') as ok`,
        )
      ).rows[0].ok;
    await assert.rejects(active, /permission denied/);
    await db.exec("set role authenticated");
    const claims = {
      session_id: id,
      role: "authenticated",
      sub: id,
      exp: Math.floor(Date.now() / 1000) + 900,
      aal: "aal2",
    };
    for (const change of [
      { aal: "aal1" },
      { sub: factor },
      { session_id: factor },
      { exp: 1 },
      {},
    ]) {
      await db.query("select set_config('test.claims',$1,false)", [
        JSON.stringify({ ...claims, ...change }),
      ]);
      assert.equal(await active(), !Object.keys(change).length);
    }
    for (const mutation of [
      "update auth.sessions set created_at=now()-interval '11 minutes'",
      "update auth.sessions set created_at=now(),not_after=now()",
      "delete from auth.sessions",
    ]) {
      await db.exec("reset role;" + mutation + ";set role authenticated;");
      assert.equal(await active(), false);
    }
  } finally {
    await db.close();
  }
});
