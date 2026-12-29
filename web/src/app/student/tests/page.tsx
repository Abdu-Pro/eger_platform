import { guardPage } from "@/server/owner-access";
import { config, session, plans, published } from "@/server/student";
import {
  actions,
  exams,
  isExam,
  todayEAT,
  type ExamPlan,
} from "@/domain/exams";
import { Head } from "@/components/ui";
import { Editor } from "@/features/exams/editor";
import { Choices, Decisions, Nav, blank } from "@/features/exams/shared";
export const dynamic = "force-dynamic";
export default async function ExamDesk({
  searchParams,
}: {
  searchParams: Promise<{ exam?: string; state?: string }>;
}) {
  await guardPage("/student/tests");
  const { exam, state } = await searchParams;
  const selected = isExam(exam) ? exam : "sat";
  const c = await config();
  const who = c && (await session(c).catch(() => undefined));
  const active = who && (await who.db.rpc("eger_exam_access"));
  if (!active || active.data !== true || !who)
    return (
      <div className="exams">
        <Head
          label="Private test desk"
          title="Exam plans unavailable"
          copy={
            c
              ? "Sign in with a current test session to open private plans."
              : "Private saving is disabled in this preview. Try the unsaved planner in a guide."
          }
        />
        <a className="button primary" href="/sign-in">
          Account access
        </a>
        <Nav />
      </div>
    );
  const result = await Promise.all([
    who.db
      .from("eger_exam_plans")
      .select("exam,minutes,target,step,due,done")
      .eq("owner_id", who.id)
      .order("exam"),
    plans(who),
    published(who.db),
  ]).catch(() => null);
  if (!result || result[0].error)
    return <p role="alert">Exam plans could not be loaded. Reload to retry.</p>;
  const [rows, saved, items] = result;
  const records = rows.data as ExamPlan[];
  const current = records.find((p) => p.exam === selected);
  const today = todayEAT(new Date());
  return (
    <div className="exams">
      <Head
        label={"Private · " + today + " EAT"}
        title="My exam plans"
        copy="One plan per exam across all saved colleges. Changes here never complete a college requirement."
      >
        <a href="/student">Saved applications</a>
      </Head>
      {state && (
        <p className="notice" role="status">
          {state === "saved"
            ? "Exam plan saved."
            : state === "removed"
              ? "Exam plan removed."
              : "Changes could not be saved. Check your session and retry."}
        </p>
      )}
      {!records.length && <p>No exam plans yet. Choose a test to begin.</p>}
      <div className="exam-grid">
        {records.map((p) => (
          <article key={p.exam}>
            <h2>{exams[p.exam]}</h2>
            <p>
              {actions[p.step]} · {p.due}
            </p>
            <strong>
              {p.done ? "Complete" : p.due < today ? "Overdue" : "To do"} ·{" "}
              {p.minutes} min/week
            </strong>
          </article>
        ))}
      </div>
      <Choices privateDesk selected={selected} />
      <Editor
        key={selected}
        plan={current ?? blank(selected, today)}
        privateDesk
        today={today}
      />
      {current && (
        <details>
          <summary>Remove {exams[selected]} plan</summary>
          <form method="post" action="/api/exams">
            <input type="hidden" name="exam" value={selected} />
            <button
              className="button secondary"
              name="remove"
              value="confirmed"
            >
              Confirm removal
            </button>
          </form>
        </details>
      )}
      <Nav />
      <Decisions
        items={items.filter(
          (i) => saved.some((p) => p.id === i.id) && !i.publication?.withdrawn,
        )}
      />
    </div>
  );
}
