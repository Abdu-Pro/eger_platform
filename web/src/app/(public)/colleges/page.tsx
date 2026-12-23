import { Suspense } from "react";
import { Explore } from "@/features/public/catalog";
export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading colleges…</p>}>
      <Explore />
    </Suspense>
  );
}
