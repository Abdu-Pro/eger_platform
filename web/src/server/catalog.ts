import "server-only";
import { headers } from "next/headers";
import { runtimeMode } from "@/domain/runtime-mode";
import { colleges } from "@/domain/catalog";
import { client, config, published } from "@/server/student";
export async function catalog() {
  const h=await headers();
  const mode=runtimeMode(process.env,h.get("host"),h.get("x-forwarded-host"));
  if(mode === "closed") throw Error("Catalog unavailable");
  const c = await config();
  if (!c) {
    // A broken isolated configuration is not a disconnected preview.
    if (mode !== "local-preview") throw Error("Catalog unavailable");
    return {items:colleges, connected:false};
  }
  return {items:(await published(client(c))).filter(i=>!i.publication?.withdrawn), connected:true};
}
