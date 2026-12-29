import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { runtimeMode } from "@/domain/runtime-mode";
import { proofTargetHeader, proofMethodHeader, verifyInteractiveProof } from "@/domain/owner-edge-proof.mjs";
import { createHash } from "node:crypto";
import { colleges } from "@/domain/catalog";
export async function ownerAccess(expectedPath?:string): Promise<boolean> {
  try {
    if(process.env.EGER_MODE!=="owner-interactive-stage")return false;
    const h=await headers();const target=h.get(proofTargetHeader),method=h.get(proofMethodHeader);
    if(!target||!(method==="GET"||method==="HEAD")||(expectedPath!==undefined&&new URL(target).pathname!==expectedPath))return false;
    // Even after Proxy, verify the cryptographic request proof again at the data boundary.
    if(!await verifyInteractiveProof(new Request(target,{method,headers:{host:h.get("host")??"",cookie:h.get("cookie")??"","x-eger-owner-proof":h.get("x-eger-owner-proof")??""}}),process.env)) return false;
    return createHash("sha256").update(JSON.stringify(colleges)).digest("hex")==="8ebdfcb34825d2ba228aea9ba284565c7ddd99ca906d778ee3097395f676e744";
  }catch{return false;}
}

// Use at all SSR pages before rendering. The hosted packaging candidate deliberately does not depend on Next middleware.
export async function guardPage(path:string):Promise<void>{
  const h=await headers();
  if(process.env.EGER_MODE==="owner-interactive-stage"){if(!await ownerAccess(path))notFound();return;}
  if(runtimeMode(process.env,h.get("host"),h.get("x-forwarded-host"))==="closed")notFound();
}