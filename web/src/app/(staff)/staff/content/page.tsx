import { guardPage } from "@/server/owner-access";
import Link from "next/link";
import { Queue } from "@/features/staff/queue";
import { config } from "@/server/student";
export const dynamic = "force-dynamic";
export default async function Page() {
  await guardPage("/staff/content");
  const enabled = await config();
  return (
    <>
      <Queue />
      {enabled && (
        <Link href="/staff/workspace" className="button primary">
          Open isolated staff desk
        </Link>
      )}
    </>
  );
}
