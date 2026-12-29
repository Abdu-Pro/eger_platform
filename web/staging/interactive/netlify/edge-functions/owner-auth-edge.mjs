/* global Netlify */
// Exact auth controls are resolved at the edge, before the framework catch-all.
// Do not send passwords or authenticator codes into the Next server handler.
import { interactiveEdge } from "../../../../src/domain/owner-edge-proof.mjs";
import { handle } from "../../../functions/gate.mjs";
export const config={path:["/login","/logout"],onError:"fail",rateLimit:{windowLimit:30,windowSize:60,aggregateBy:["ip","domain"]}};
const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"private, no-store, max-age=0","Netlify-CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, noarchive"}});
export async function edgeAuth(request,context,env,send=fetch){
  try{const u=new URL(request.url);const control=!u.search&&!u.hash&&((u.pathname==="/login"&&["GET","POST"].includes(request.method))||(u.pathname==="/logout"&&request.method==="POST"));if(!control)return deny();
    // interactiveEdge verifies pinned provider identity, origin, mode and proof-key format.
    // The callback invokes only the existing MFA provider flow, not Netlify's next route.
    return interactiveEdge(request,context,env,send,passed=>handle(passed,{...env,CONTEXT:"production"},send));
  }catch{return deny();}
}
export default async function ownerAuth(request,context){
  const keys=["EGER_MODE","STAGE_MODE","STAGE_ORIGIN","STAGE_SITE_ID","STAGE_EDGE_PROOF_KEY","STAGE_REF","STAGE_KEY","STAGE_UID","STAGE_FACTOR","STAGE_EMAIL"];
  return edgeAuth(request,context,Object.fromEntries(keys.map(k=>[k,Netlify.env.get(k)])));
}
