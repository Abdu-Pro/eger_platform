"use client";
import { Select, Tray } from "@/features/public/catalog";
import "./planner.css";
import { useRef, useState } from "react";
import Link from "next/link";
import { Head, Panel, Fact } from "@/components/ui";
import { usePlan } from "@/components/workspace";
import { colleges, cycle, type College } from "@/domain/catalog";
import {
  summary,
  tasksFor,
  targetNote,
  validTarget,
  type Track,
  type Application,
} from "@/domain/planner";

function Progress({ item, plan }: { item: College; plan: Application }) {
  const { status, count, total, next } = summary(item, plan);
  return (
    <div className="progress">
      <div role="status">
        <span className={"badge " + (count === total ? "known" : "review")}>
          {status}
        </span>{" "}
        {count} of {total} tasks
      </div>
      <progress
        aria-label={item.name + " checklist progress"}
        value={count}
        max={total}
      />
      <small>
        {next
          ? "Next · " + next
          : "All sample tasks checked. Nothing was submitted."}
      </small>
    </div>
  );
}
function Open({ item }: { item: College }) {
  const { dispatch } = usePlan();
  return (
    <Link
      className="button primary"
      href={"/app/applications/" + item.id}
      onClick={() => dispatch({ kind: "start", id: item.id, cycle })}
    >
      Open checklist
    </Link>
  );
}

export function Plan() {
  const { saved, save, plans, dispatch } = usePlan();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<College | null>(null);
  const [message, announce] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const records = colleges.filter((c) =>
    plans.some((p) => p.id === c.id && p.cycle === cycle),
  );
  return (
    <div className="planner">
      <Head
        label="Student desk · Application preview"
        title="My plan"
        copy="Fictional records in this tab only. Refresh clears all progress."
      >
        <Link className="button primary" href="/colleges">
          Add a college →
        </Link>
      </Head>
      <p className="notice neutral-notice">
        Opening a checklist starts one plan per college for {cycle}. Removing a
        saved college keeps its plan. No account or application submission.
      </p>
      <h2>My Colleges</h2>
      <Tray items={colleges} />
      <div role="status">{message}</div>
      <section className="panel app-list">
        <div className="panelhead">
          <h2>Saved shortlist ({saved.length})</h2>
        </div>
        {!saved.length && (
          <div className="panelbody">
            <p>No saved colleges yet. Choose Save in Explore.</p>
            <Link className="button secondary" href="/colleges">
              Explore colleges
            </Link>
          </div>
        )}
        {colleges
          .filter((c) => saved.includes(c.id))
          .map((item) => (
            <article
              key={item.id}
              className="short-row"
              aria-label={item.name + " shortlist"}
            >
              <div>
                <div className="kicker">{cycle}</div>
                <h3>{item.name}</h3>
                <p className="meta">{item.program}</p>
                <strong>
                  {plans.find((p) => p.id === item.id)
                    ? summary(
                        item,
                        plans.find((p) => p.id === item.id)!,
                      ).status
                    : "Shortlisted"}
                </strong>
                <div>Admission · {item.facts[2].text}</div>
                <div>Aid · {item.facts[3].text}</div>
                <Select item={item} />
              </div>
              <div className="plan-actions">
                <Link
                  className="button secondary"
                  href={"/colleges/" + item.id}
                >
                  View profile
                </Link>
                {records.includes(item) ? (
                  <Link
                    className="button secondary"
                    href={"/app/applications/" + item.id}
                  >
                    Resume checklist
                  </Link>
                ) : (
                  <Open item={item} />
                )}
                <button
                  className="button secondary"
                  onClick={() => {
                    save(item.id);
                    announce(item.name + " removed from shortlist.");
                    heading.current?.focus();
                  }}
                >
                  Remove from shortlist
                </button>
              </div>
            </article>
          ))}
      </section>
      <section className="panel app-list">
        <div className="panelhead">
          <h2 ref={heading} tabIndex={-1}>
            Application records ({records.length})
          </h2>
        </div>
        {!records.length && (
          <p className="panelbody">
            Open a saved college’s checklist to track admission and funding
            separately.
          </p>
        )}
        {records.map((item) => {
          const plan = plans.find(
            (p) => p.id === item.id && p.cycle === cycle,
          )!;
          return (
            <article
              key={item.id}
              className="plan-record"
              aria-label={item.name + " plan"}
            >
              <div>
                <div className="kicker">{cycle}</div>
                <h3>{item.name}</h3>
                <Progress item={item} plan={plan} />
              </div>
              <div className="plan-dates">
                {(["admission", "funding"] as const).map((track, i) => (
                  <div key={track}>
                    <b>{i ? "Funding" : "Admission"} · sample</b>
                    <div>{item.facts[2 + i].text}</div>
                    <div className="meta">
                      My target · {plan.targets[track] || "Not set"}
                    </div>
                  </div>
                ))}
              </div>
              <div className="plan-actions">
                <Open item={item} />
                <button
                  className="button secondary"
                  onClick={() => {
                    setPending(item);
                    dialog.current?.showModal();
                  }}
                >
                  Remove plan
                </button>
              </div>
            </article>
          );
        })}
      </section>
      <dialog
        ref={dialog}
        aria-labelledby="remove-heading"
        aria-describedby="remove-copy"
        className="plan-dialog"
      >
        <h2 id="remove-heading">Remove {pending?.name}?</h2>
        <p id="remove-copy">
          This clears the {cycle} checklist and personal dates. Your saved
          shortlist stays unchanged.
        </p>
        <form method="dialog" className="plan-actions">
          <button className="button secondary">Cancel</button>
          <button
            type="button"
            className="button primary"
            onClick={() => {
              if (!pending) return;
              dialog.current?.close();
              dispatch({ kind: "remove", id: pending.id, cycle });
              announce(pending.name + " plan removed.");
              heading.current?.focus();
            }}
          >
            Confirm removal
          </button>
        </form>
      </dialog>
    </div>
  );
}

function TrackPanel({
  item,
  plan,
  track,
}: {
  item: College;
  plan: Application;
  track: Track;
}) {
  const { dispatch } = usePlan();
  const admission = track === "admission",
    title = admission ? "Admission" : "Funding",
    due = item.facts[admission ? 2 : 3];
  const tasks = tasksFor(item, track),
    target = plan.targets[track];
  const [invalid, setInvalid] = useState(false);
  const count = tasks.filter((t) => plan.completed.includes(t.key)).length;
  const note = targetNote(target, due);
  return (
    <section className="panel" aria-label={title + " checklist"}>
      <div className="panelhead">
        <h2>{title} checklist</h2>
        <span className="pill">
          {count}/{tasks.length}
        </span>
      </div>
      <div className="panelbody">
        <div className="kicker">College deadline · fictional</div>
        <Fact value={due} />
        <label className="field">
          {admission ? "Personal target date" : "Funding target date"}
          <input
            type="date"
            min="1000-01-01"
            max="9999-12-31"
            value={target}
            aria-invalid={invalid}
            aria-describedby={track + "-note"}
            onChange={(e) => {
              const date = e.currentTarget.value;
              const bad =
                e.currentTarget.validity.badInput || !validTarget(date);
              setInvalid(bad);
              if (!bad)
                dispatch({ id: item.id, cycle, kind: "date", track, date });
            }}
          />
        </label>
        <p
          id={track + "-note"}
          className={
            invalid || (due.dateISO && target >= due.dateISO)
              ? "date-warning"
              : "meta"
          }
          aria-live="polite"
        >
          {invalid ? "Enter a complete date or clear the field." : note}
        </p>
        <button
          className="button secondary"
          disabled={!target && !invalid}
          onClick={() => {
            setInvalid(false);
            dispatch({ kind: "date", id: item.id, cycle, track, date: "" });
          }}
        >
          Clear {track} target
        </button>
      </div>
      {tasks.map((t) => {
        const checked = plan.completed.includes(t.key);
        return (
          <label className={"task" + (checked ? " done" : "")} key={t.key}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() =>
                dispatch({ id: item.id, cycle, kind: "toggle", task: t.key })
              }
              aria-labelledby={t.key}
              aria-describedby={t.key + "-hint"}
            />
            <span>
              <strong id={t.key}>{t.label}</strong>
              <small id={t.key + "-hint"}>{t.hint}</small>
            </span>
          </label>
        );
      })}
    </section>
  );
}

export function Checklist({ item }: { item: College }) {
  const { plans, dispatch } = usePlan();
  const plan = plans.find((p) => p.id === item.id && p.cycle === cycle);
  return (
    <div className="planner">
      <Head
        label={"Application preview · " + cycle}
        title={item.name}
        copy="College dates are fictional. Personal targets are editable calendar reminders with no time or time zone."
      >
        <Link className="button secondary" href="/app/colleges">
          Return to my plan
        </Link>
      </Head>
      {plan ? (
        <>
          <section className="panel panelbody plan-summary">
            <Progress item={item} plan={plan} />
            <Link className="button secondary" href={"/colleges/" + item.id}>
              Check sample evidence
            </Link>
          </section>
          <div className="plan-grid">
            <TrackPanel item={item} plan={plan} track="admission" />
            <TrackPanel item={item} plan={plan} track="funding" />
          </div>
        </>
      ) : (
        <Panel title="No active checklist">
          <p>
            This preview resets on refresh. Start a sample plan for {cycle}{" "}
            without an account.
          </p>
          <button
            className="button primary"
            onClick={() => dispatch({ id: item.id, cycle, kind: "start" })}
          >
            Start sample plan
          </button>
        </Panel>
      )}
    </div>
  );
}
