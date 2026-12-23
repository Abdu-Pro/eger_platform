import { Profile } from "@/features/public/catalog";
import { colleges } from "@/domain/catalog";
import { notFound } from "next/navigation";
export function generateStaticParams() {
  return colleges.map((c) => ({ slug: c.id }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const key = (await params).slug;
  const item = colleges.find((c) => c.id === key);
  if (!item) notFound();
  return <Profile item={item} />;
}
