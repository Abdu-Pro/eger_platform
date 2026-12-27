"use client";
import { useState } from "react";
import { actions, exams, schedule, type ExamPlan } from "@/domain/exams";

export function Editor({
  plan,
  today,
  privateDesk = false,
}: {
  plan: ExamPlan;
  today: string;
  privateDesk?: boolean;
}) {
  const [target, setTarget] = useState(plan.target ?? "");
  const [minutes, setMinutes] = useState(String(plan.minutes));
  const [step, setStep] = useState(plan.step);
  const [done, setDone] = useState(plan.done);
  const [due, setDue] = useState(plan.due);
  const [printed, setPrinted] = useState(false);
  const forecast = schedule(target, Number(minutes), today, false);
  const problem =
    due < today && !done
      ? "This action is overdue. Pick a new day or mark it complete."
      : target && due > target
        ? "Your next action falls after your target. Review both dates."
        : "";
  return (
    <section className="panel exam-editor">
      <div className="panelhead">
        <h2>
          {exams[plan.exam]} ·{" "}
          {privateDesk ? "Shared plan" : "Try a weekly plan"}
        </h2>
      </div>
      <div className="panelbody">
        <p>
          {privateDesk
            ? "One personal plan across your colleges. Saving replaces this exam’s previous step."
            : "Guest preview. Nothing here is saved or transferred."}{" "}
          Dates are personal calendar days in Ethiopia.
        </p>
        <form
          method="post"
          action={privateDesk ? "/api/exams" : undefined}
          onSubmit={privateDesk ? undefined : (e) => e.preventDefault()}
        >
          <input type="hidden" name="exam" value={plan.exam} />
          <div className="exam-grid">
            <label>
              Personal test target (optional)
              <input
                type="date"
                name="target"
                min="2026-01-01"
                max="2035-12-31"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </label>
            <label>
              Minutes per week (0–600)
              <input
                name="minutes"
                type="text"
                pattern="([0-5]?[0-9]{1,2}|600)"
                maxLength={3}
                title="Enter whole minutes from 0 to 600"
                inputMode="numeric"
                min="0"
                max="600"
                required
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
          </div>
          <aside className="notice" aria-live="polite">
            <strong>This week</strong>
            <p>{forecast.note}</p>
            {forecast.sessions.map(([label, n], i) => (
              <span className="exam-block" key={i}>
                {label} · {n} min
              </span>
            ))}
          </aside>
          <div className="exam-grid">
            <label>
              Next action
              <select
                aria-label="Next action"
                name="step"
                value={step}
                onChange={(e) => {
                  setStep(e.target.value as ExamPlan["step"]);
                  setDone(false);
                }}
              >
                {Object.entries(actions).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Action date
              <input
                type="date"
                name="due"
                required
                min="2026-01-01"
                max="2035-12-31"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
            <label>
              Progress
              <select
                aria-label="Progress"
                name="done"
                value={done ? "yes" : "no"}
                onChange={(e) => setDone(e.target.value === "yes")}
              >
                <option value="no">To do</option>
                <option value="yes">Complete</option>
              </select>
            </label>
          </div>
          <p aria-live="polite">
            {problem}{" "}
            {done
              ? "Step complete. Pick the next skill or review your work."
              : actions[step] + " · " + (due || "Choose a date")}
          </p>
          <div className="exam-links">
            {privateDesk ? (
              <button className="button primary">
                Save {exams[plan.exam]} plan
              </button>
            ) : (
              <a
                className="button primary"
                href={"/student/tests?exam=" + plan.exam}
              >
                Open private {exams[plan.exam]} plan
              </a>
            )}
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                setPrinted(true);
                window.print();
              }}
            >
              Print plan
            </button>
          </div>
          {printed && (
            <small>Store printouts privately on shared devices.</small>
          )}
        </form>
      </div>
    </section>
  );
}
