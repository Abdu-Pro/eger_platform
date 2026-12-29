"use client";
import { Reading } from "./reading";
import "./comparison-grid.css";
import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  eligible,
  MAX_COMPARE,
  type Datum,
  filter,
  criteria,
  cycle,
  pair,
  costs,
  type College,
} from "@/domain/catalog";
import { Dates, Award } from "./funding";
import { Head, Fact, Panel } from "@/components/ui";
import { usePlan } from "@/components/workspace";
export function Save({ item }: { item: College }) {
  const { saved, save } = usePlan();
  const on = saved.includes(item.id);
  if (item.publication)
    return (
      <Link className="button secondary" href="/student">
        Open student plan
      </Link>
    );
  return (
    <button
      aria-label={(on ? "Unsave " : "Save ") + item.name}
      className="button secondary"

      onClick={() => save(item.id)}
    >
      {on ? "✓ Saved" : "Save"}
    </button>
  );
}
export function Tray({
  items,
  here = false,
}: {
  items: College[];
  here?: boolean;
}) {
  const { selected, select, setComparison } = usePlan();
  const counter = useRef<HTMLElement>(null);
  const valid = items.filter(eligible);
  const ready = pair(selected, items).length > 0;
  return (
    <div className="choice-box">
      <div className="choice-controls">
        <strong ref={counter} tabIndex={-1} role="status">
          {selected.length} of {MAX_COMPARE} selected
          {selected.length === MAX_COMPARE ? " · Remove one to switch" : ""}
        </strong>
        {!here &&
          (ready ? (
            <Link className="button primary" href="/compare">
              Compare {selected.length === 2 ? "two" : selected.length} →
            </Link>
          ) : (
            <span>Choose 2–4 colleges</span>
          ))}
        {!!selected.length && (
          <button
            className="button secondary"
            onClick={() => {
              setComparison([]);
              counter.current?.focus();
            }}
          >
            Clear selection
          </button>
        )}
      </div>
      {!!selected.length && (
        <ol className="choices">
          {selected.map((id, index) => {
            const name =
              valid.find((c) => c.id === id)?.name ??
              "Unavailable · remove this choice";
            return (
              <li key={id}>
                <span>
                  {index + 1}. {name}
                </span>
                {index > 0 && (
                  <button
                    aria-label={"Move earlier " + name}
                    onClick={() => {
                      const next = [...selected];
                      next.splice(index, 1);
                      next.splice(index - 1, 0, id);
                      setComparison(next);
                      if (index === 1) counter.current?.focus();
                    }}
                  >
                    Earlier
                  </button>
                )}
                <button
                  aria-label={"Remove from comparison " + name}
                  onClick={() => {
                    select(id);
                    counter.current?.focus();
                  }}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
export function Select({ item }: { item: College }) {
  const { selected, select } = usePlan();
  const on = selected.includes(item.id);
  if (!eligible(item)) return <span>Unavailable for comparison</span>;
  return (
    <label className="pick">
      <input
        type="checkbox"
        checked={on}
        disabled={!on && selected.length >= MAX_COMPARE}
        aria-label={"Compare " + item.name}
        onChange={() => select(item.id)}
      />{" "}
      Compare
    </label>
  );
}
export function Explore({
  items,
  connected,
}: {
  items: College[];
  connected: boolean;
}) {
  const params = useSearchParams();
  return (
    <Results
      items={items}
      connected={connected}
      key={params.toString()}
      initial={(params.get("q") ?? "").slice(0, 64)}
    />
  );
}
function Results({
  initial,
  items,
  connected,
}: {
  initial: string;
  items: College[];
  connected: boolean;
}) {
  const [q, setQ] = useState(initial),
    [status, setStatus] = useState("");
  const rows = filter(q, status, items);
  function reset() {
    setStatus("");
    setQ("");
  }
  return (
    <>
      <Head
        label="Discover / Colleges"
        title="Explore colleges"
        copy="Compare 2–4 fictional colleges. Unknown eligibility means you need to check. Permission to apply does not guarantee funding."
      />
      <Reading />
      <div className="layout">
        <aside className="filterpanel panel">
          <h2>Filters</h2>
          <label className="field">
            Funding evidence
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All records</option>
              <option value="known">Known</option>
              <option value="unknown">Unknown</option>
              <option value="none">Not offered</option>
            </select>
          </label>
          <button className="button secondary" onClick={reset}>
            Clear filters
          </button>
        </aside>
        <section className="results">
          <label className="field">
            Search colleges or programs
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={64}
            />
          </label>
          <div className="choice-controls">
            <span role="status">{rows.length} results</span>
            <Link
              className="button secondary"
              href={connected ? "/student" : "/app/colleges"}
            >
              My Colleges
            </Link>
          </div>
          <Tray items={items} />
          {!rows.length && (
            <p className="notice">
              No matches. <button onClick={reset}>Reset search</button>
            </p>
          )}
          {rows.map((item) => (
            <article className="college-row panel" key={item.id}>
              <div className="initial" aria-hidden>
                {item.name[0]}
              </div>
              <div>
                <h2>
                  <Link className="college-title" href={"/colleges/" + item.id}>
                    {item.name}
                  </Link>
                </h2>
                {item.publication?.stale && (
                  <p className="notice">Stale record. Verify again.</p>
                )}
                <div className="meta">{item.program} · Fall 2027</div>
                <div className="facts">
                  <div>
                    <small>Funding</small>
                    <Fact value={item.funding} />
                  </div>
                  <span>
                    <small>Admission deadline</small>
                    {item.facts[2].state === "stale"
                      ? "Needs fresh review"
                      : item.facts[2].text}
                  </span>
                </div>
                <div className="facts">
                  <div>
                    <small>International aid eligibility</small>
                    <Fact value={item.facts[6]} />
                  </div>
                  <span>
                    <small>Aid deadline</small>
                    {item.facts[3].state === "stale"
                      ? "Needs fresh review"
                      : item.facts[3].text}
                  </span>
                </div>
              </div>
              <div className="row-actions">
                <Save item={item} />
                <Select item={item} />
              </div>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
export function Compare({
  items,
  connected,
}: {
  items: College[];
  connected: boolean;
}) {
  const { selected } = usePlan(),
    rows = pair(selected, items);
  return (
    <>
      <Head
        label="College research"
        title="Compare your options."
        copy="Fall 2027 · Unknown does not mean ineligible."
      >
        <Link href="/colleges" className="button secondary">
          Change selection
        </Link>
      </Head>
      <Tray items={items} here />
      {!rows.length ? (
        <p className="notice">
          Select 2–4 colleges in Explore to compare requirements.
        </p>
      ) : (
        <ComparisonGrid rows={rows} connected={connected} />
      )}
      <Link
        href={connected ? "/student" : "/app/colleges"}
        className="button primary"
      >
        View my plan →
      </Link>
    </>
  );
}
export function Profile({ item }: { item: College }) {
  const { selected } = usePlan();
  return (
    <>
      <Head
        label={"Fictional profile · " + cycle}
        title={item.name}
        copy={item.program + " · First-year entry"}
      >
        <Save item={item} />
      </Head>
      <div className="profile-tools">
        <Link className="button secondary" href="/colleges">
          Back to colleges
        </Link>
        <Select item={item} />
        <Link
          className="button primary"
          href={selected.length >= 2 ? "/compare" : "/colleges"}
        >
          {selected.length >= 2 ? "Compare selection →" : "Choose colleges"}
        </Link>
        <Link
          className="button secondary"
          href={item.publication ? "/student" : "/app/colleges"}
        >
          My plan
        </Link>
      </div>
      <div className="detail-grid dossier">
        <div className="stack">
          {item.publication && (
            <Panel title="Catalog evidence">
              <p>
                {item.publication.source} · {item.publication.cycle} · Checked{" "}
                {item.publication.checkedOn} · Revision{" "}
                {item.publication.version}
              </p>
              <p>
                {item.publication.stale
                  ? "Stale record. Verify again before relying on it."
                  : "Independently published fictional evidence."}
              </p>
            </Panel>
          )}
          <Panel title="Application deadlines">
            <Dates item={item} />
          </Panel>
          <Panel title="Costs and requirements">
            {[0, 1, 4, 5, 6].map((i) => (
              <div key={i} className="fact-row">
                <strong>{criteria[i]}</strong>
                <Fact value={item.facts[i]} />
              </div>
            ))}
          </Panel>
        </div>
        <div className="stack">
          <Award item={item} />
          <Link className="button primary" href="/scholarships">
            Browse all funding →
          </Link>
          <Panel title="Before you decide">
            <p>
              Confirm the intake, award rules and deadlines with the college. A
              missing source leaves the answer open. A prior-cycle rule needs a
              fresh review.
            </p>
            <p>
              All amounts are fictional annual units. None of these records has
              official verification.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

const missing: Datum = {
  text: "Check with the college",
  state: "unknown",
  evidence: { status: "missing" },
};

export function ComparisonGrid({
  rows,
  connected,
}: {
  rows: College[];
  connected: boolean;
}) {
  const metrics: [string, (item: College) => Datum][] = [
    ...[2, 3, 0, 1, 4, 5, 6].map((i): [string, (item: College) => Datum] => [
      criteria[i],
      (item) => item.facts[i],
    ]),
    ...(["Fees", "Travel"] as const).map(
      (cost): [string, (item: College) => Datum] => [
        cost + " estimate",
        (item) =>
          (connected ? item.publishedCosts?.[cost] : undefined) ?? missing,
      ],
    ),
    ["International first-year aid route", (item) => item.funding],
    ...costs.map((cost): [string, (item: College) => Datum] => [
      "Aid coverage: " + cost,
      (item) => item.coverage?.[cost] ?? missing,
    ]),
  ];

  return (
    <div
      className="cg"
      role="region"
      aria-label="College comparison table"
      tabIndex={0}
    >
      <table
        className="cg-table"
        role="table"
        style={{ "--cg-cols": rows.length } as CSSProperties}
      >
        <caption className="sr">Fictional college comparison</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th className="cg-corner" scope="col" role="columnheader">
              Requirement
            </th>
            {rows.map((item) => (
              <th
                key={item.id}
                scope="col"
                role="columnheader"
                aria-label={item.name}
              >
                <h2>
                  <Link href={"/colleges/" + item.id}>{item.name}</Link>
                </h2>
                <Save item={item} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {metrics.map(([label, get]) => (
            <tr key={label} role="row">
              <th scope="row" role="rowheader">
                {label}
              </th>
              {rows.map((item) => (
                <td key={item.id} role="cell">
                  <span className="cg-school" aria-hidden="true">
                    {item.name}
                  </span>
                  <Fact value={get(item)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
