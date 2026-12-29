import "server-only";
import { headers } from "next/headers";
import { proofTargetHeader, proofMethodHeader, verifyInteractiveProof } from "@/domain/owner-edge-proof.mjs";
import { createHash } from "node:crypto";
import { colleges } from "@/domain/catalog";
export async function ownerAccess(): Promise<boolean> {
  try {
    if(process.env.EGER_MODE!=="owner-interactive-stage")return false;
    const h=await headers();const target=h.get(proofTargetHeader),method=h.get(proofMethodHeader);
    if(!target||!(method==="GET"||method==="HEAD"))return false;
    // Even after Proxy, verify the cryptographic request proof again at the data boundary.
    if(!await verifyInteractiveProof(new Request(target,{method,headers:{host:h.get("host")??"",cookie:h.get("cookie")??"","x-eger-owner-proof":h.get("x-eger-owner-proof")??""}}),process.env)) return false;
    return createHash("sha256").update(JSON.stringify(colleges)).digest("hex")==="8ebdfcb34825d2ba228aea9ba284565c7ddd99ca906d778ee3097395f676e744";
  }catch{return false;}
}
