import { guardPage } from "@/server/owner-access";
import Link from "next/link";
import { Head } from "@/components/ui";
export default async function Page() {
  await guardPage("/admissions");
  return (
    <>
      <Head
        label="Guide preview"
        title="Admissions and tests"
        copy="Check the application route, funding deadlines and testing rules for each college."
      />
      <div className="stack">
        <Link className="button primary" href="/tests/sat">
          SAT planning
        </Link>
        <Link className="button secondary" href="/tests/english">
          English proficiency
        </Link>
      </div>
    </>
  );
}
