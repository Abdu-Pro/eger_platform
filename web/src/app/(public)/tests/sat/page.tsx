import { guardPage } from "@/server/owner-access";
import { Guide } from "@/features/exams/guide";
export default async function Page() {
  await guardPage("/tests/sat");
  return <Guide exam="sat" />;
}
