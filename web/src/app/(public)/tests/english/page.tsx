import { guardPage } from "@/server/owner-access";
import { Guide } from "@/features/exams/guide";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ exam?: string }>;
}) {
  await guardPage("/tests/english");
  const { exam } = await searchParams;
  return <Guide exam={exam === "ielts" || exam === "det" ? exam : "toefl"} />;
}
