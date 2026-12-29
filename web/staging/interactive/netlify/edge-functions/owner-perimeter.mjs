/* global Netlify */
// Candidate only: not inside the active Netlify deployment directory.
import { interactiveEdge } from "../../../../src/domain/owner-edge-proof.mjs";
export const config={path:"/*",onError:"fail",rateLimit:{windowLimit:180,windowSize:60,aggregateBy:["ip","domain"]}};
export default async function ownerPerimeter(request,context){
  const keys=["EGER_MODE","STAGE_MODE","STAGE_ORIGIN","STAGE_SITE_ID","STAGE_EDGE_PROOF_KEY","STAGE_REF","STAGE_KEY","STAGE_UID","STAGE_FACTOR","STAGE_EMAIL"];
  const env=Object.fromEntries(keys.map(key=>[key,Netlify.env.get(key)]));
  if(["/login","/logout"].includes(new URL(request.url).pathname))return new Response(null,{status:403,headers:{"Cache-Control":"private, no-store, max-age=0","Netlify-CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, noarchive"}});
  return interactiveEdge(request,context,env,fetch,nextRequest=>context.next(nextRequest));
}
