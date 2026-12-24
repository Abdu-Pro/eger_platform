import { Suspense } from "react";
import { Explore } from "@/features/public/catalog";
import { catalog } from "@/server/catalog";
export default async function Page() {
  const {items} = await catalog();
  return (
    <Suspense fallback={<p role="status">Loading colleges…</p>}>
      <Explore items={items} />
    </Suspense>
  );
}
