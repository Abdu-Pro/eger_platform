import "server-only";
import { colleges } from "@/domain/catalog";
import { client, config, published } from "@/server/student";
export async function catalog() {
  const c = await config();
  if (!c) {
    // A broken isolated configuration is not a disconnected preview.
    if (process.env.EGER_MODE === "isolated-ci") throw Error("Catalog unavailable");
    return {items:colleges, connected:false};
  }
  return {items:await published(client(c)), connected:true};
}
