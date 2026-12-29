import { NextRequest, NextResponse } from "next/server";
import { runtimeMode } from "@/domain/runtime-mode";
import { verifyInteractiveProof, proofHeader, proofTargetHeader, proofMethodHeader, proofNonce, interactiveCsp } from "@/domain/owner-edge-proof.mjs";
const protect={"Cache-Control":"private, no-store, max-age=0","Netlify-CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, noarchive"};
const deny=()=>new NextResponse(null,{status:403,headers:protect});
export async function proxy(request: NextRequest) {
  if (process.env.EGER_MODE!=="owner-interactive-stage" && runtimeMode(process.env,request.headers.get("host"),request.headers.get("x-forwarded-host")) !== "closed") return NextResponse.next();
  if(process.env.EGER_MODE!=="owner-interactive-stage")return deny();
  try{
    // TLS terminates upstream; never infer origin from forwarded headers. A signed proof binds the pinned HTTPS origin and actual request path.
    const origin=process.env.STAGE_ORIGIN;
    if(!origin||request.headers.get("host")!==new URL(origin).host)return deny();
    const target=origin+request.nextUrl.pathname+request.nextUrl.search;
    const h=new Headers(request.headers);h.delete(proofTargetHeader);h.delete(proofMethodHeader);
    if(!await verifyInteractiveProof(new Request(target,{method:request.method,headers:h}),process.env))return deny();
    h.set(proofTargetHeader,target);h.set(proofMethodHeader,request.method);
    // Per-response script nonce for actual Next hydration; no unsafe-inline scripts or eval.
    const nonce=proofNonce(h.get(proofHeader));if(!nonce)return deny();const csp=interactiveCsp(nonce);
    h.set("x-nonce",nonce);h.set("Content-Security-Policy",csp);
    const response=NextResponse.next({request:{headers:h}});for(const [k,v] of Object.entries(protect)) response.headers.set(k,v);
    response.headers.set("Content-Security-Policy",csp);response.headers.delete(proofHeader);return response;
  }catch{return deny();}
}
export const config={matcher:["/:path*"]};
