import { Checklist } from "@/features/student/plan";
import { colleges } from "@/domain/catalog";
import { notFound } from "next/navigation";
export function generateStaticParams() {
  return colleges.map((c) => ({ id: c.id }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const key = (await params).id;
  const item = colleges.find((c) => c.id === key);
  if (!item) notFound();
  return <Checklist item={item} />;
}
