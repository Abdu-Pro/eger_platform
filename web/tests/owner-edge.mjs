import test from "node:test";
import assert from "node:assert/strict";
import {interactiveEdge,interactiveRoute,verifyInteractiveProof,proofHeader} from "../src/domain/owner-edge-proof.mjs";
const origin="https://synthetic-stage.netlify.app",host=new URL(origin).host,id="11111111-1111-4111-8111-111111111111",factor="22222222-2222-4222-8222-222222222222",cookie="__Host-eger-stage="+Buffer.from(JSON.stringify({alg:"ES256",typ:"JWT"})).toString("base64url")+"."+Buffer.from(JSON.stringify({sub:id,aal:"aal2",exp:Math.floor(Date.now()/1000)+900})).toString("base64url")+".test-signature";
const env={EGER_MODE:"owner-interactive-stage",STAGE_MODE:"owner-rehearsal",STAGE_ORIGIN:origin,STAGE_SITE_ID:"33333333-3333-4333-8333-333333333333",STAGE_EDGE_PROOF_KEY:"ab".repeat(32),STAGE_REF:"z".repeat(20),STAGE_KEY:"sb_publishable_"+"x".repeat(27),STAGE_UID:id,STAGE_FACTOR:factor,STAGE_EMAIL:"eger-test@example.invalid"};
const ctx={deploy:{published:true,context:"production"},site:{id:env.STAGE_SITE_ID,name:"synthetic-stage",url:"http://synthetic-stage.netlify.app/"}};
const make=(path,headers={},method="GET")=>new Request(origin+path,{method,headers:{host,cookie,...headers}});
async function send(url){return Response.json(url.endsWith("/user")?{id,email:env.STAGE_EMAIL,email_confirmed_at:"confirmed",is_anonymous:false,factors:[{status:"verified",factor_type:"totp",id:factor}]}:true);}
test("interactive route allowlist separates real app pages from API and private controls",()=>{
  for(const p of ["/","/colleges?q=computer&_rsc=abc","/colleges/northfield","/compare","/app/colleges","/reading","/_next/static/chunks/test.js","/fonts/Inter.woff2"])assert.ok(interactiveRoute(make(p)),p);
  for(const p of ["/api/session","/student","/staff/content","/colleges/harvard","/.netlify/functions/gate","/_next/image","/sample.mjs","/colleges/%6eorthfield","/colleges?q=a&q=b","/compare?q=x","/_next/static/chunks/test.js?foo=bar"])assert.equal(interactiveRoute(make(p)),null,p);
  assert.equal(interactiveRoute(make("/compare",{},"POST")),null);
});
test("edge denies guests, stale deploy, forged host, invalid provider or disabled mode before next",async()=>{
  const never=async()=>assert.fail("origin reached");
  for(const [req,context,settings,upstream] of [[make("/colleges",{cookie:"",[proofHeader]:"forged"}),ctx,env,send],[make("/",{host:"evil.invalid"}),ctx,env,send],[make("/"),{...ctx,deploy:{published:false,context:"production"}},env,send],[make("/"),ctx,{...env,STAGE_MODE:"disabled"},send],[make("/"),ctx,env,async()=>Response.json(false)],[make("/api/session"),ctx,env,send]])assert.equal((await interactiveEdge(req,context,settings,upstream,never)).status,403);
});
test("only verified owner gets a short-lived proof bound to request, cookie and origin; cache is forbidden",async()=>{
  const now=Date.now();let forwarded;
  const result=await interactiveEdge(make("/colleges?_rsc=abc",{[proofHeader]:"forged","x-middleware-subrequest":"proxy"}),ctx,env,send,async req=>{forwarded=req;assert.equal(req.headers.has("x-middleware-subrequest"),false);assert.equal(await verifyInteractiveProof(req,env,now),true);return new Response("fictional only",{headers:{"Cache-Control":"public, max-age=999","CDN-Cache-Control":"public","Set-Cookie":"should-not-leak=1",[proofHeader]:req.headers.get(proofHeader)}});},now);
  assert.equal(await result.text(),"fictional only");assert.match(result.headers.get("cache-control"),/no-store/);assert.equal(result.headers.has(proofHeader),false);assert.equal(result.headers.has("set-cookie"),false);assert.equal(result.headers.has("cdn-cache-control"),false);
  const proof=forwarded.headers.get(proofHeader);
  for(const request of [make("/compare",{[proofHeader]:proof}),make("/colleges?_rsc=changed",{[proofHeader]:proof}),make("/colleges?_rsc=abc",{cookie:"__Host-eger-stage=other.session.test",[proofHeader]:proof}),make("/colleges?_rsc=abc",{[proofHeader]:proof},"HEAD")])assert.equal(await verifyInteractiveProof(request,env,now),false);
  assert.equal(await verifyInteractiveProof(forwarded,env,now+30001),false);assert.equal(await verifyInteractiveProof(forwarded,{...env,STAGE_EDGE_PROOF_KEY:"cd".repeat(32)},now),false);assert.equal(await verifyInteractiveProof(forwarded,{...env,STAGE_SITE_ID:"44444444-4444-4444-8444-444444444444"},now),false);
});

test("auth-control delegation preserves secure cookie but strips incoming or outgoing proof", async()=>{
  const req=make("/login",{[proofHeader]:"forged","x-middleware-subrequest":"fake"});
  const result=await interactiveEdge(req,ctx,env,()=>assert.fail("edge must not authenticate generic login GET"),async passed=>{assert.equal(passed.headers.has(proofHeader),false);assert.equal(passed.headers.has("x-middleware-subrequest"),false);return new Response("generic",{headers:{"Set-Cookie":"test-only=1; Secure; HttpOnly",[proofHeader]:"internal","x-middleware-request-x-eger-owner-proof":"internal"}})});
  assert.equal(await result.text(),"generic");assert.match(result.headers.get("set-cookie"),/Secure; HttpOnly/);assert.equal(result.headers.has(proofHeader),false);assert.equal(result.headers.has("x-middleware-request-x-eger-owner-proof"),false);
  assert.equal((await interactiveEdge(make("/login?probe=1"),ctx,env,send,()=>assert.fail("bad path"))).status,403);
  assert.equal((await interactiveEdge(req,{...ctx,deploy:{published:false,context:"production"}},env,send,()=>assert.fail("old alias"))).status,403);
  let calls=0;const malformed=make("/colleges",{cookie:"__Host-eger-stage=fake.session.test"});assert.equal((await interactiveEdge(malformed,ctx,env,async()=>{calls++;return Response.json(true)},()=>assert.fail("junk passed"))).status,403);assert.equal(calls,0);
});

test("provider immutable site ID and name must match; display URL is not trusted",async()=>{
  const req=make("/login"),never=()=>assert.fail("wrong site reached downstream");
  for(const invalid of [{...ctx,site:{...ctx.site,id:"44444444-4444-4444-8444-444444444444"}},{...ctx,site:{...ctx.site,name:"another-stage"}},{...ctx,site:{url:origin}},{...ctx,deploy:{published:true,context:"deploy-preview"}}])assert.equal((await interactiveEdge(req,invalid,env,send,never)).status,403);
  for(const settings of [{...env,STAGE_SITE_ID:""},{...env,STAGE_SITE_ID:"not-a-site"},{...env,STAGE_ORIGIN:"https://another-stage.netlify.app"}])assert.equal((await interactiveEdge(req,ctx,settings,send,never)).status,403);
  assert.equal((await interactiveEdge(req,ctx,env,send,async()=>new Response("login"))).status,200);
});
