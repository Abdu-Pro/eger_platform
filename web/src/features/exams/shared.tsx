import Link from "next/link";
import { Fact } from "@/components/ui";
import { type College } from "@/domain/catalog";
import { exams, type Exam, type ExamPlan } from "@/domain/exams";
import "./exams.css";
export function blank(exam: Exam, today: string): ExamPlan {
  return {
    exam,
    target: null,
    minutes: 180,
    step: "verify",
    due: today,
    done: false,
  };
}
export function Nav() {
  return (
    <nav className="exam-links" aria-label="Test guides">
      <a href="/tests">Test decisions</a>
      <a href="/tests/sat">SAT guide</a>
      <a href="/tests/english">English guide</a>
      <a href="/student/tests">My exam plans</a>
    </nav>
  );
}
export function Choices({
  selected,
  privateDesk = false,
}: {
  selected: Exam;
  privateDesk?: boolean;
}) {
  return (
    <nav className="exam-links" aria-label="Choose exam">
      {(Object.keys(exams) as Exam[]).map((k) => (
        <a
          key={k}
          aria-current={k === selected ? "page" : undefined}
          className={"button " + (k === selected ? "primary" : "secondary")}
          href={
            privateDesk
              ? "/student/tests?exam=" + k
              : k === "sat"
                ? "/tests/sat"
                : "/tests/english?exam=" + k
          }
        >
          {exams[k]}
        </a>
      ))}
    </nav>
  );
}
export function Decisions({ items }: { items: College[] }) {
  return (
    <section>
      <h2>Which test would change your options?</h2>
      <p>
        Fictional Fall 2027 policies. A required SAT deserves a timing check
        first. An optional SAT is a choice. Ask about missing rules before
        paying.
      </p>
      {!items.length && (
        <p>
          No saved college policies to compare yet.{" "}
          <Link href="/colleges">Explore colleges</Link>
        </p>
      )}
      <div className="exam-grid">
        {items.map((c) => (
          <article key={c.id}>
            <div className="kicker">Hypothetical · Fall 2027</div>
            <h3>{c.name}</h3>
            <dl>
              {[
                ["SAT", 4],
                ["English", 5],
                ["Aid eligibility", 6],
                ["Aid deadline", 3],
                ["Admission deadline", 2],
              ].map(([label, index]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <Fact value={c.facts[Number(index)]} />
                  </dd>
                </div>
              ))}
              <dt>Score receipt</dt>
              <dd>Unknown · ask admissions</dd>
            </dl>
            {!c.publication && c.id === "pine-junction" && c.facts[5].state === "known" && (
              <p>
                Fictional format rule · IELTS Academic at a test centre only.
                Other formats unconfirmed.
              </p>
            )}
            <a href={"/colleges/" + c.id}>Check {c.name} evidence</a>
          </article>
        ))}
      </div>
    </section>
  );
}
