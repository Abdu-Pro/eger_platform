import { redirect } from "next/navigation";
import { Plan } from "@/features/student/plan";
export default function Page() {
  if (process.env.EGER_MODE === "isolated-ci") redirect("/student");
  return <Plan />;
}
