// Owner-only interactive perimeter; deployment remains explicitly gated.
// Only a verified hosting edge can mint a short-lived server-to-server proof.
import { verifyHostedOwner } from "./owner-provider.mjs";
export const proofHeader="x-eger-owner-proof";
export const proofTargetHeader="x-eger-owner-target";
export const proofMethodHeader="x-eger-owner-method";
const ownerCookie="__Host-eger-stage=";
const paths=new Set(["/","/colleges","/compare","/scholarships","/admissions","/tests","/tests/sat","/tests/english","/app/colleges","/app/settings","/reading"]);
const slugs=new Set(["northfield","harbor","meadow","cedar","pine-junction"]);
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)??[],x=>parseInt(x,16));
const empty=()=>new Response(null,{status:403,headers:{"Cache-Control":"private, no-store, max-age=0","Netlify-CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, noarchive"}});
export function interactiveRoute(request){
  try{
    const u=new URL(request.url),p=u.pathname;
    if(!["GET","HEAD"].includes(request.method)||u.hash||p.includes("%")||p.includes("//")||p.includes("\\"))return null;
    const params=[...u.searchParams];
    if(params.length>2||new Set(params.map(([k])=>k)).size!==params.length||params.some(([k,v])=>k==="_rsc"?!/^[a-zA-Z0-9_-]{1,64}$/.test(v):k==="q"?p!=="/colleges"||v.length>64:k==="exam"?p!=="/tests/english"||!["toefl","ielts","det"].includes(v):true))return null;
    if(paths.has(p)||/^\/colleges\/[a-z-]+$/.test(p)&&slugs.has(p.split("/").pop())||/^\/app\/applications\/[a-z-]+$/.test(p)&&slugs.has(p.split("/").pop()))return "page";
    if(params.length)return null;
    if(/^\/_next\/static\/[a-zA-Z0-9_./-]+\.(?:js|css|woff2)$/.test(p)||/^\/fonts\/(?:Inter|Unbounded|NotoSansEthiopic)\.woff2$/.test(p))return "asset";
    return null;
  }catch{return null;}
}
const siteIdPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
// Netlify's display URL is not stable across runtimes (observed live mismatch).
// Require an independently configured immutable site ID and matching provider site name,
// plus the exact canonical HTTPS origin/Host on every incoming request.
export function trustedInteractiveSite(request,context,env){
  try{
    const u=new URL(request.url);
    if(!siteIdPattern.test(env.STAGE_SITE_ID??"")||!/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.netlify\.app$/.test(env.STAGE_ORIGIN??""))return false;
    const expectedName=new URL(env.STAGE_ORIGIN).hostname.slice(0,-".netlify.app".length);
    return context?.deploy?.published===true&&context.deploy.context==="production"&&context.site?.id===env.STAGE_SITE_ID&&context.site?.name===expectedName&&u.origin===env.STAGE_ORIGIN&&request.headers.get("host")===u.host&&env.EGER_MODE==="owner-interactive-stage"&&env.STAGE_MODE==="owner-rehearsal"&&/^[a-f0-9]{64}$/.test(env.STAGE_EDGE_PROOF_KEY??"");
  }catch{return false;}
}
function binding(request,env){
  const u=new URL(request.url);
  if(!siteIdPattern.test(env.STAGE_SITE_ID??"")||env.STAGE_MODE!=="owner-rehearsal"||env.EGER_MODE!=="owner-interactive-stage"||!/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.netlify\.app$/.test(env.STAGE_ORIGIN??"")||u.origin!==env.STAGE_ORIGIN||request.headers.get("host")!==u.host||!/^([a-f0-9]{64})$/.test(env.STAGE_EDGE_PROOF_KEY??"")||!interactiveRoute(request))return null;
  const tokens=(request.headers.get("cookie")??"").split(";").map(v=>v.trim()).filter(v=>v.startsWith(ownerCookie));
  if(tokens.length!==1)return null;
  const token=tokens[0].slice(ownerCookie.length);
  if(token.length>3800||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return null;
  return {u,token};
}
async function signedInput(request,env,bound,stamp,nonce){
  const digest=hex(await crypto.subtle.digest("SHA-256",encoder.encode(bound.token)));
  return encoder.encode(JSON.stringify(["eger-stage-v3",env.STAGE_SITE_ID,stamp,nonce,request.method,bound.u.origin,bound.u.pathname,bound.u.search,env.STAGE_UID,digest]));
}
const key=(env)=>crypto.subtle.importKey("raw",unhex(env.STAGE_EDGE_PROOF_KEY),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
export async function verifyInteractiveProof(request,env,now=Date.now()){
  try{
    const bound=binding(request,env);if(!bound)return false;
    const proof=request.headers.get(proofHeader)??"";
    const match=/^v3\.(\d{13})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(proof);
    if(!match)return false;
    const stamp=Number(match[1]);if(!Number.isSafeInteger(stamp)||stamp>now+3000||now-stamp>30000)return false;
    return await crypto.subtle.verify("HMAC",await key(env),unhex(match[3]),await signedInput(request,env,bound,stamp,match[2]));
  }catch{return false;}
}
export function proofNonce(proof){return /^v3\.\d{13}\.([a-f0-9]{32})\.[a-f0-9]{64}$/.exec(proof??"")?.[1]??null;}
export function interactiveCsp(nonce){if(!/^[a-f0-9]{32}$/.test(nonce??""))throw Error();return `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;}
export async function interactiveEdge(request,context,env,send,next,testNow){
  try{
    if(!trustedInteractiveSite(request,context,env))return empty();
    const u=new URL(request.url);
    const control=!u.search&&!u.hash&&((u.pathname==="/login"&&(request.method==="GET"||request.method==="POST"))||(u.pathname==="/logout"&&request.method==="POST"));
    if(control){
      // Auth routes have their own proven rate-limited Functions v2 handler; no Next fallback or proof is minted here.
      const authHeaders=new Headers(request.headers);for(const name of [...authHeaders.keys()])if(name.startsWith("x-eger-owner-")||name.startsWith("x-middleware-"))authHeaders.delete(name);
      const auth=await next(new Request(request,{headers:authHeaders}));const out=new Headers(auth.headers);
      for(const name of [...out.keys()])if(name.startsWith("x-middleware-")||name.startsWith("x-eger-owner-"))out.delete(name);
      out.set("Cache-Control","private, no-store, max-age=0");out.set("Netlify-CDN-Cache-Control","no-store");out.set("X-Robots-Tag","noindex, noarchive");
      return new Response(auth.body,{status:auth.status,headers:out});
    }
    const bound=binding(request,env);if(!bound)return empty();
    // Untrusted JWT fields only reject obvious junk before network work; they never establish identity or authorization.
    try{const claims=JSON.parse(atob(bound.token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));if(claims.sub!==env.STAGE_UID||claims.aal!=="aal2"||!Number.isFinite(claims.exp)||claims.exp*1000<=(testNow??Date.now()))return empty();}catch{return empty();}
    const verified=await verifyHostedOwner(request,{...env,CONTEXT:"production"},send);
    if(!verified.ok||verified.userId!==env.STAGE_UID)return empty();
    const now=testNow??Date.now(),nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
    const mac=hex(await crypto.subtle.sign("HMAC",await key(env),await signedInput(request,env,bound,now,nonce)));
    const headers=new Headers(request.headers);headers.delete(proofHeader);headers.delete(proofTargetHeader);headers.delete(proofMethodHeader);headers.set(proofHeader,`v3.${now}.${nonce}.${mac}`);headers.set(proofTargetHeader,bound.u.href);headers.set(proofMethodHeader,request.method);headers.set("x-nonce",nonce);headers.set("Content-Security-Policy",interactiveCsp(nonce));
    // Reject requests carrying forged routing/control values rather than forward them to Next.
    for(const name of [...headers.keys()]) if(name.startsWith("x-middleware-")||["x-nextjs-data","x-matched-path","x-invoke-path","x-invoke-query","x-now-route-matches","x-forwarded-host"].includes(name))headers.delete(name);
    const response=await next(new Request(request,{headers}));
    const out=new Headers(response.headers);for(const name of [...out.keys()])if(name.startsWith("x-middleware-")||name.startsWith("x-eger-owner-"))out.delete(name);out.delete("Set-Cookie");out.delete("CDN-Cache-Control");out.delete("Surrogate-Control");out.set("Cache-Control","private, no-store, max-age=0");out.set("Netlify-CDN-Cache-Control","no-store");out.set("X-Robots-Tag","noindex, noarchive");out.set("X-Content-Type-Options","nosniff");out.set("Referrer-Policy","same-origin");out.set("Vary","Cookie, RSC, Next-Router-State-Tree, Next-Router-Prefetch, Next-Url");out.set("Content-Security-Policy",interactiveCsp(nonce));
    return new Response(response.body,{status:response.status,headers:out});
  }catch{return empty();}
}
