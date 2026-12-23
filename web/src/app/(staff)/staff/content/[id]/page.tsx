import { Queue } from "@/features/staff/queue";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if ((await params).id !== "meadow") notFound();
  return <Queue review />;
}
