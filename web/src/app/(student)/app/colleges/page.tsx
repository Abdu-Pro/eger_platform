import { guardPage } from "@/server/owner-access";
import { redirect } from "next/navigation";
import { Plan } from "@/features/student/plan";
export default async function Page() {
  await guardPage("/app/colleges");
  if (process.env.EGER_MODE === "isolated-ci") redirect("/student");
  return <Plan />;
}
