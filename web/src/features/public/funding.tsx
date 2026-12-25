import Link from "next/link";
import { Fact } from "@/components/ui";
import { costs, criteria, type College } from "@/domain/catalog";
export function Dates({ item }: { item: College }) {
  return (
    <div className="award-dates">
      {[2, 3].map((i) => (
        <div key={i}>
          <strong>{criteria[i]}</strong>
          <Fact value={item.facts[i]} />
        </div>
      ))}
    </div>
  );
}
export function Award({
  item,
  list = false,
}: {
  item: College;
  list?: boolean;
}) {
  const coverage = item.coverage;
  return (
    <article
      className="award panel funding-card"
      aria-label={item.name + " funding"}
    >
      <div>
        <div className="kicker">{item.name}</div>
        <h2>{item.award}</h2>
      </div>
      <Fact value={item.funding} />
      {item.publishedCosts && <div className="coverage">{costs.map(cost=><div key={cost}><b>{cost} estimate</b><Fact value={item.publishedCosts![cost]}/></div>)}</div>}
      {item.coverage && item.publication && <p>Coverage is separate from estimated costs. Full tuition is not a full ride. An aid route is not an award guarantee.</p>}
      {coverage ? (
        <div className="coverage">
          {costs.map((cost) => (
            <div key={cost}>
              <b>{cost}</b>
              <Fact value={coverage[cost]} />
            </div>
          ))}
        </div>
      ) : (
        <p>
          {item.funding.state === "unknown"
            ? "Ask whether funding exists before ruling this college out."
            : "This sample excludes first-year applicants from this grant only. Other funding has not been assessed."}
        </p>
      )}
      {item.publication && !list && <div><strong>International first-year aid eligibility</strong><Fact value={item.facts[6]}/></div>}
      {list && (
        <>
          <Dates item={item} />
          <div>
            <strong>Aid eligibility</strong>
            <Fact value={item.facts[6]} />
          </div>
          <footer>
            <Link className="button secondary" href={"/colleges/" + item.id}>
              View {item.name} →
            </Link>
          </footer>
        </>
      )}
    </article>
  );
}
