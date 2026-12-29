import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { createServer } from "node:net";
const port=await new Promise((resolve,reject)=>{const server=createServer();server.once("error",reject);server.listen(0,"127.0.0.1",()=>{const p=server.address().port;server.close(()=>resolve(p));});});
const host=`127.0.0.1:${port}`;
const ask=(path,headers={})=>new Promise((resolve,reject)=>{const req=request({hostname:"127.0.0.1",port,path,headers:{host,...headers}},res=>{let body="";res.setEncoding("utf8");res.on("data",c=>body+=c);res.on("end",()=>resolve({status:res.statusCode,body,headers:res.headers}));});req.setTimeout(12000,()=>req.destroy(new Error("timeout")));req.on("error",reject);req.end();});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(mode,mark,check){
  const env={...process.env,NEXT_TELEMETRY_DISABLED:"1"}; delete env.EGER_MODE; for(const k of Object.keys(env)) if(k.startsWith("STAGE_")||["NETLIFY","VERCEL","CF_PAGES","AWS_LAMBDA_FUNCTION_NAME","CONTEXT","DEPLOY_ID","URL","DEPLOY_URL"].includes(k)) delete env[k];
  if(mode) env.EGER_MODE=mode; if(mark)env.NETLIFY="true";
  const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(port)],{env,stdio:"ignore"});
  const exited=new Promise(resolve=>child.once("exit",resolve));
  try { let ready=false; for(let i=0;i<40;i++){if(child.exitCode!==null)throw Error("Next exited before ready");try{await ask("/");ready=true;break}catch{await delay(250)}} if(!ready)throw Error("Next was not ready");await check(); }
  finally {if(child.exitCode===null){child.kill(); await exited;}}
}
const deny=async(path,headers={})=>{const response=await ask(path,headers);assert.equal(response.status,403,path);assert.equal(response.body,"",path);assert.match(response.headers["cache-control"],/no-store/);};
const paths=["/","/colleges","/compare","/reading","/student","/staff/content","/api/session","/_next/static/invalid.js","/fonts/Inter.woff2"];
await run(undefined,false,async()=>{for(const p of paths)await deny(p);await deny("/colleges?_rsc=probe",{RSC:"1","x-middleware-subrequest":"proxy"});});
await run("local-preview",true,async()=>{for(const p of paths)await deny(p);});
await run("local-preview",false,async()=>{const r=await ask("/colleges");assert.equal(r.status,200);assert.match(r.body,/Northfield University/); const asset=r.body.match(/src="(\/_next\/static\/[^"?]+\.js)"/); assert.ok(asset,"Missing real Next bundle"); assert.equal((await ask(asset[1])).status,200);const api=await ask("/api/session");assert.equal(api.status,503); await deny("/colleges",{host:"foreign.invalid"});await deny("/reading",{"x-forwarded-host":"foreign.invalid"});});
console.log("PASS: missing mode and hosted marker deny full Next routes, assets and RSC; explicit loopback preview intact and API disabled");
