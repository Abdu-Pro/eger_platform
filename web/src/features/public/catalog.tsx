"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { filter, criteria, cycle, pair, costs, type College } from "@/domain/catalog";
import { Dates, Award } from "./funding";
import { Head, Fact, Panel } from "@/components/ui";
import { usePlan } from "@/components/workspace";
export function Save({ item }: { item: College }) {
  const { saved, save } = usePlan();
  const on = saved.includes(item.id);
  if (item.publication) return <Link className="button secondary" href="/student">Open student plan</Link>;
  return (
    <button
      aria-label={(on ? "Unsave " : "Save ") + item.name}
      className="button secondary"
      aria-pressed={on}
      onClick={() => save(item.id)}
    >
      {on ? "✓ Saved" : "Save"}
    </button>
  );
}
function Select({ item }: { item: College }) {
  const { selected, select } = usePlan();
  const on = selected.includes(item.id);
  return (
    <label className="pick">
      <input
        type="checkbox"
        checked={on}
        disabled={!on && selected.length === 2}
        aria-label={"Compare " + item.name}
        onChange={() => select(item.id)}
      />{" "}
      Compare
    </label>
  );
}
export function Explore({items}: {items: College[]}) {
  const params = useSearchParams();
  return (
    <Results
      items={items}
      key={params.toString()}
      initial={(params.get("q") ?? "").slice(0, 64)}
    />
  );
}
function Results({ initial,items }: { initial: string; items: College[] }) {
  const [q, setQ] = useState(initial),
    [status, setStatus] = useState("");
  const { selected, select } = usePlan(),
    rows = filter(q, status, items);
  function reset() {
    setStatus("");
    setQ("");
  }
  return (
    <>
      <Head
        label="Discover / Colleges"
        title="Explore colleges"
        copy="Compare two fictional colleges. Unknown eligibility means you need to check. Permission to apply does not guarantee funding."
      />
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
          <div className="comparebar">
            <span role="status">
              {rows.length} results · {selected.length} of 2 selected
            </span>
            {selected.length === 2 ? (
              <Link className="button primary" href="/compare">
                Compare two →
              </Link>
            ) : (
              <button className="button primary" disabled>
                Compare two
              </button>
            )}
            {selected.length > 0 && (
              <button
                className="button secondary"
                onClick={() => selected.forEach(select)}
              >
                Clear selection
              </button>
            )}
          </div>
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
                {item.publication?.stale && <p className="notice">Stale record. Verify again.</p>}
                <div className="meta">{item.program} · Fall 2027</div>
                <div className="facts">
                  <div>
                    <small>Funding</small>
                    <Fact value={item.funding} />
                  </div>
                  <span>
                    <small>Admission deadline</small>
                    {item.facts[2].text}
                  </span>
                </div>
                <div className="facts">
                  <div>
                    <small>International aid eligibility</small>
                    <Fact value={item.facts[6]} />
                  </div>
                  <span>
                    <small>Aid deadline</small>
                    {item.facts[3].text}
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
export function Compare({items,connected}: {items: College[];connected:boolean}) {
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
      {!rows.length ? (
        <p className="notice">
          Select exactly two colleges in Explore to compare requirements.
        </p>
      ) : (
        <table className="comparison-table">
          <caption className="sr">Fictional college comparison</caption>
          <thead>
            <tr>
              <th className="criteria-label" scope="col">
                Requirement
              </th>
              {rows.map((item) => (
                <th key={item.id} scope="col">
                  <h2>
                    <Link href={"/colleges/" + item.id}>{item.name}</Link>
                  </h2>
                  <Save item={item} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[2, 3, 0, 1, 4, 5, 6].map((i) => (
              <tr key={i}>
                <th scope="row">{criteria[i]}</th>
                {rows.map((item) => (
                  <td key={item.id}>
                    <Fact value={item.facts[i]} />
                  </td>
                ))}
              </tr>
            ))}
            {connected && rows.every(item=>item.publishedCosts) && <>
              {(["Fees","Travel"] as const).map(cost=><tr key={cost}><th scope="row">{cost} estimate</th>{rows.map(item=><td key={item.id}><Fact value={item.publishedCosts![cost]}/></td>)}</tr>)}
              <tr><th scope="row">International first-year aid route</th>{rows.map(item=><td key={item.id}><Fact value={item.funding}/></td>)}</tr>
              {costs.map(cost=><tr key={"coverage-"+cost}><th scope="row">Aid coverage: {cost}</th>{rows.map(item=><td key={item.id}><Fact value={item.coverage![cost]}/></td>)}</tr>)}
            </>}
          </tbody>
        </table>
      )}
      <Link href={connected ? "/student" : "/app/colleges"} className="button primary">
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
          href={selected.length === 2 ? "/compare" : "/colleges"}
        >
          {selected.length === 2 ? "Compare two →" : "Choose colleges"}
        </Link>
        <Link className="button secondary" href={item.publication ? "/student" : "/app/colleges"}>
          My plan
        </Link>
      </div>
      <div className="detail-grid dossier">
        <div className="stack">
          {item.publication && <Panel title="Catalog evidence"><p>{item.publication.source} · {item.publication.cycle} · Checked {item.publication.checkedOn} · Revision {item.publication.version}</p><p>{item.publication.stale ? "Stale record. Verify again before relying on it." : "Independently published fictional evidence."}</p></Panel>}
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
