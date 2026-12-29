// Local real Next browser integration through a simulated trusted hosting edge; no internet or provider account.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { interactiveEdge, proofHeader } from "../src/domain/owner-edge-proof.mjs";
import { handle } from "../staging/functions/gate.mjs";
const origin="https://synthetic-stage.netlify.app",host=new URL(origin).host,id="11111111-1111-4111-8111-111111111111",factor="22222222-2222-4222-8222-222222222222",token=Buffer.from(JSON.stringify({alg:"ES256",typ:"JWT"})).toString("base64url")+"."+Buffer.from(JSON.stringify({sub:id,aal:"aal2",exp:Math.floor(Date.now()/1000)+900})).toString("base64url")+".test-signature";
const env={EGER_MODE:"owner-interactive-stage",STAGE_MODE:"owner-rehearsal",STAGE_ORIGIN:origin,STAGE_EDGE_PROOF_KEY:"ab".repeat(32),STAGE_REF:"z".repeat(20),STAGE_KEY:"sb_publishable_"+"x".repeat(27),STAGE_UID:id,STAGE_FACTOR:factor,STAGE_EMAIL:"eger-test@example.invalid"};
const ctx={deploy:{published:true,context:"production"},site:{url:origin}};
let valid=true,external=0,errors=[],denied=[],rscSuccess=0;
async function send(url){const path=new URL(url).pathname;if(path.endsWith("/token"))return Response.json({user:{id},access_token:"first.test.token"});if(path.endsWith("/challenge"))return Response.json({id:factor});if(path.endsWith("/verify")){valid=true;return Response.json({access_token:token});}if(path.endsWith("/logout")){valid=false;return new Response(null,{status:204});}return Response.json(path.endsWith("/user")?{id,email:env.STAGE_EMAIL,email_confirmed_at:"confirmed",is_anonymous:false,factors:[{status:"verified",factor_type:"totp",id:factor}]}:valid);}
const port=await new Promise((resolve,reject)=>{const s=createServer();s.once("error",reject);s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const noProxy=process.argv.includes("--without-proxy");
async function assertDirectDenied(response){if(!noProxy){assert.equal(response.status,403);return;}assert.ok([403,404,503].includes(response.status),`Unexpected direct status ${response.status}`);assert.doesNotMatch(await response.text(),/Northfield University|Harbor College|PRIVATE STAGING/i);}
const upstream=async req=>new Promise((resolve,reject)=>{const u=new URL(req.url);const headers=Object.fromEntries(req.headers);delete headers["accept-encoding"];delete headers["content-length"]; const call=request({hostname:"127.0.0.1",port,path:u.pathname+u.search,method:req.method,headers},res=>{const chunks=[];res.on("data",c=>chunks.push(c));res.on("end",()=>{const body=Buffer.concat(chunks);const h=new Headers();for(const [k,v] of Object.entries(res.headers))if(v&&!['transfer-encoding','connection'].includes(k))h.set(k,Array.isArray(v)?v.join(','):String(v));resolve(new Response(body.length&&![204,304].includes(res.statusCode)?body:null,{status:res.statusCode,headers:h}));});});call.setTimeout(15000,()=>call.destroy(new Error("upstream timeout")));call.on("error",reject);call.end();});
const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(port)],{env:{...process.env,...env,NEXT_TELEMETRY_DISABLED:"1"},stdio:"ignore"});
const exited=new Promise(resolve=>child.once("exit",resolve));let browser;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
  let ready=false;for(let i=0;i<40;i++){try{const unauth=await upstream(new Request(origin+"/colleges",{headers:{host}}));await assertDirectDenied(unauth);ready=true;break}catch{if(child.exitCode!==null)throw Error("Next process exited");await wait(250);}}if(!ready)throw Error("Next not ready");
  // A direct Next request bearing a fake proof and session cookie cannot access the app.
  for(const [path,extra] of [["/colleges",{}],["/reading",{"x-eger-owner-target":origin+"/colleges","x-eger-owner-method":"GET"}],["/app/applications/northfield",{"x-middleware-subrequest":"proxy"}],["/colleges?_rsc=probe",{RSC:"1","Next-Router-State-Tree":"%5B%22%22%5D"}]])await assertDirectDenied(await upstream(new Request(origin+path,{headers:{host,cookie:"__Host-eger-stage="+token,[proofHeader]:"forged",...extra}})));
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--host-resolver-rules=MAP * ~NOTFOUND"]});
  const bc=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
  await bc.route("**/*",async route=>{const r=route.request(),u=new URL(r.url());if(u.origin!==origin){external++;return route.abort();}const h=await r.allHeaders();h.host=host; if(r.method()==="POST"){h["content-length"]=String(r.postDataBuffer()?.length??0);if(h.origin===origin&&h.referer?.startsWith(origin+"/"))h["sec-fetch-site"]??="same-origin";}const req=new Request(r.url(),{method:r.method(),headers:h,body:r.postDataBuffer()});const response=await interactiveEdge(req,ctx,env,send,async passed=>["/login","/logout"].includes(new URL(passed.url).pathname)?handle(passed,{...env,CONTEXT:"production"},send):upstream(passed));if(response.status>=400)denied.push([u.pathname,u.search,response.status]);const hs=Object.fromEntries(response.headers);assert.equal(hs[proofHeader],undefined);assert.equal(hs["x-eger-owner-target"],undefined);assert.ok(Object.keys(hs).every(k=>!k.startsWith("x-middleware-")));if(h.rsc==="1"&&response.status===200&&/text\/x-component/.test(hs["content-type"]??""))rscSuccess++;return route.fulfill({status:response.status,headers:hs,body:Buffer.from(await response.arrayBuffer())});});
  const page=await bc.newPage();page.setDefaultTimeout(12000);page.on("pageerror",err=>errors.push(String(err)));page.on("console",m=>{if(m.type()==="error"&&/content.security.policy|violat.*directive|refused to load/i.test(m.text()))errors.push(m.text());});
  async function deniedNavigation(path){const guest=await bc.newPage();const before=denied.length;try{const r=await guest.goto(origin+path);assert.equal(r.status(),403)}catch(e){if(!/ERR_HTTP_RESPONSE_CODE_FAILURE|chrome-error:\/\/chromewebdata/.test(String(e)))throw e;}finally{await guest.close();}assert.equal(denied.length,before+1);assert.equal(denied.at(-1)[2],403);}
  await deniedNavigation("/colleges");
  await page.goto(origin+"/login");await page.getByLabel("Staging password").fill("synthetic-password-only");await page.getByLabel("Authenticator code").fill("123456");await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.locator("body[data-theme]").waitFor();
  const cookies=await bc.cookies();assert.equal(cookies.length,1);assert.ok(cookies[0].secure&&cookies[0].httpOnly&&cookies[0].sameSite==="Strict");
  const resp=await page.goto(origin+"/colleges");assert.equal(resp.status(),200);assert.match(resp.headers()["content-security-policy"],/nonce-/);assert.match(resp.headers()["cache-control"],/no-store/);
  await page.locator("body[data-theme]").waitFor();assert.equal(await page.locator(".college-row").count(),5);await page.getByText("PRIVATE STAGING",{exact:true}).waitFor();
  await page.getByRole("searchbox").fill("Harbor");assert.equal(await page.locator(".college-row").count(),1);await page.getByRole("searchbox").fill("");
  for(const name of ["Northfield University","Harbor College","Meadow Institute","Pine Junction University"])await page.getByRole("checkbox",{name:"Compare "+name,exact:true}).check();
  await page.getByRole("link",{name:/Compare 4/}).click();await page.locator("table").waitFor();assert.ok(await page.locator("table").getByText("Northfield University",{exact:true}).count());
  await page.screenshot({path:"test-results/owner-interactive-compare.png"});
  await page.getByRole("link",{name:"Change selection"}).click();await page.getByRole("button",{name:"Save Northfield University"}).click();await page.getByRole("link",{name:"My Colleges",exact:true}).click();await page.getByRole("link",{name:"Open checklist"}).waitFor();
  await page.screenshot({path:"test-results/owner-interactive-planner.png"});
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(rscSuccess>0,"No successful RSC soft navigation");assert.deepEqual(denied.slice(1).filter(([p])=>p!=="/favicon.ico"),[]);
  for(const path of ["/staff/content","/api/session","/.netlify/functions/gate"]) await deniedNavigation(path);
  await page.getByRole("button",{name:"Sign out",exact:true}).click();await page.getByLabel("Staging password").waitFor();assert.equal((await bc.cookies()).length,0);assert.equal(valid,false);
  const replay=await interactiveEdge(new Request(origin+"/colleges",{headers:{host,cookie:"__Host-eger-stage="+token}}),ctx,env,send,upstream);assert.equal(replay.status,403);await deniedNavigation("/colleges");
  assert.equal(external,0);assert.deepEqual(errors,[]);console.log("PASS: actual interactive Next UI with synthetic hosted owner proof, search, four-college comparison, local saved plan, protected routes and revoked owner denial");
}catch(e){console.error("Owner interactive local proof failed:",e.message,JSON.stringify({denied:denied.slice(-12),errors:errors.slice(-3)}));process.exitCode=1;}
finally{if(browser)await browser.close();if(child.exitCode===null){child.kill();await exited;}}
