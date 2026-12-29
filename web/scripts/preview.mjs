// Explicit local-only launcher, never overwrite an intentional runtime mode.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const conflicting=Object.keys(process.env).filter(k=>k.startsWith("STAGE_")||(["NETLIFY","VERCEL","CF_PAGES","AWS_LAMBDA_FUNCTION_NAME","CONTEXT","DEPLOY_ID","URL","DEPLOY_URL"].includes(k)&&process.env[k]));
if(conflicting.length) throw Error("Local preview unavailable; conflicting environment variable names: "+conflicting.join(", "));
const action=process.argv[2];
if(!["dev","start"].includes(action)) throw Error("dev or start required");
const extra=process.argv.slice(3);
if(extra.length && !(extra.length===2 && ["-p","--port"].includes(extra[0]) && /^\d{1,5}$/.test(extra[1]))) throw Error("Only an optional port is supported");
const entry=fileURLToPath(new URL("../node_modules/next/dist/bin/next",import.meta.url));
const child=spawn(process.execPath,[entry,action,"-H","127.0.0.1",...extra],{cwd:fileURLToPath(new URL("../",import.meta.url)),stdio:"inherit",env:{...process.env,EGER_MODE:process.env.EGER_MODE??"local-preview"}});
child.on("error",()=>{process.exitCode=1}); child.on("exit",(code)=>{process.exitCode=code??1});
for(const signal of ["SIGINT","SIGTERM"]) process.on(signal,()=>child.kill(signal));
