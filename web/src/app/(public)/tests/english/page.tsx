import { Guide } from "@/features/exams/guide";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ exam?: string }>;
}) {
  const { exam } = await searchParams;
  return <Guide exam={exam === "ielts" || exam === "det" ? exam : "toefl"} />;
}
