import { guardPage } from "@/server/owner-access";
import { Profile } from "@/features/public/catalog";
import { catalog } from "@/server/catalog";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const key = (await params).slug;
  await guardPage("/colleges/"+key);
  const {items} = await catalog();
  const item = items.find((c) => c.id === key);
  if (!item) notFound();
  return <Profile item={item} />;
}
