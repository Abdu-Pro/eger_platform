// Candidate only. The Next runtime never handles passwords or authenticator codes.
import { handle } from "../../../functions/gate.mjs";
import { trustedInteractiveSite } from "../../../../src/domain/owner-edge-proof.mjs";
export const config={path:["/login","/logout"],preferStatic:false,rateLimit:{windowSize:60,windowLimit:30,aggregateBy:["ip","domain"]}};
export default async function auth(request,context){
  if(!trustedInteractiveSite(request,context,process.env)||!['/login','/logout'].includes(new URL(request.url).pathname))return new Response(null,{status:403,headers:{"Cache-Control":"private, no-store"}});
  return handle(request,{...process.env,CONTEXT:context?.deploy?.published===true?context.deploy.context:undefined},fetch);
}
