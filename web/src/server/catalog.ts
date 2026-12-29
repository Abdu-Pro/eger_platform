import "server-only";
import { headers } from "next/headers";
import { runtimeMode } from "@/domain/runtime-mode";
import { ownerAccess } from "@/server/owner-access";
import { colleges } from "@/domain/catalog";
import { client, config, published } from "@/server/student";
export async function catalog() {
  const h=await headers();
  const mode=runtimeMode(process.env,h.get("host"),h.get("x-forwarded-host"));
  if(mode === "closed" || process.env.EGER_MODE === "owner-interactive-stage") { if(await ownerAccess()) return {items:colleges,connected:false}; throw Error("Catalog unavailable"); }
  const c = await config();
  if (!c) {
    // A broken isolated configuration is not a disconnected preview.
    if (mode !== "local-preview") throw Error("Catalog unavailable");
    return {items:colleges, connected:false};
  }
  return {items:(await published(client(c))).filter(i=>!i.publication?.withdrawn), connected:true};
}
