"use client";
import Link from "next/link";
import { Head, Panel } from "@/components/ui";
import { usePlan } from "@/components/workspace";
import { colleges, type College } from "@/domain/catalog";
export function Plan() {
  const { saved, save } = usePlan();
  return (
    <>
      <Head
        label="Student desk · Sample data"
        title="My plan"
        copy="Your shortlist lasts until you refresh. No account is connected."
      />
      <div className="stack">
        {!saved.length && <p>No saved colleges yet. Choose Save in Explore.</p>}
        {colleges
          .filter((c) => saved.includes(c.id))
          .map((c) => (
            <Panel key={c.id} title={c.name}>
              <p>Aid · {c.facts[3].text}</p>
              <p>Admission · {c.facts[2].text}</p>
              <Link
                className="button primary"
                href={"/app/applications/" + c.id}
              >
                Open checklist
              </Link>
              <button className="button secondary" onClick={() => save(c.id)}>
                Remove from shortlist
              </button>
            </Panel>
          ))}
        <Link href="/colleges" className="button secondary">
          Explore colleges
        </Link>
      </div>
    </>
  );
}
export function Checklist({ item }: { item: College }) {
  const { done, check, targets, setTarget } = usePlan();
  return (
    <>
      <Head
        label="Application preview"
        title={item.name}
        copy="A practice checklist only. Nothing is submitted."
      />
      <Panel title="College deadlines · fictional">
        <p>Admission · {item.facts[2].text}</p>
        <p>Financial aid · {item.facts[3].text}</p>
      </Panel>
      <Panel title="My next step">
        <label className="pick">
          <input
            type="checkbox"
            onChange={() => check(item.id)}
            checked={done.includes(item.id)}
          />
          Verify English requirements
        </label>
        <label className="field">
          Personal target date
          <input
            type="date"
            value={targets[item.id] ?? ""}
            onChange={(e) => setTarget(item.id, e.target.value)}
          />
        </label>
        <Link href="/app/colleges" className="button secondary">
          Return to my plan
        </Link>
      </Panel>
    </>
  );
}
