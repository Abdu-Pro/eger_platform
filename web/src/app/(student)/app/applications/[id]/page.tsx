import { Checklist } from "@/features/student/plan";
import { colleges } from "@/domain/catalog";
import { notFound } from "next/navigation";
import { ownerAccess } from "@/server/owner-access";
export function generateStaticParams() {
  return colleges.map((c) => ({ id: c.id }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if(process.env.EGER_MODE === "owner-interactive-stage" && !await ownerAccess()) notFound();
  const key = (await params).id;
  const item = colleges.find((c) => c.id === key);
  if (!item) notFound();
  return <Checklist item={item} />;
}
