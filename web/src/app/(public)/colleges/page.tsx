import { guardPage } from "@/server/owner-access";
import { Suspense } from "react";
import { Explore } from "@/features/public/catalog";
import { catalog } from "@/server/catalog";
export default async function Page() {
  await guardPage("/colleges");
  const { items, connected } = await catalog();
  return (
    <Suspense fallback={<p role="status">Loading colleges…</p>}>
      <Explore connected={connected} items={items} />
    </Suspense>
  );
}
