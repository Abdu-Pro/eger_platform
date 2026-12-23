import Link from "next/link";
import type { Datum } from "@/domain/catalog";
export function Head({
  label,
  title,
  copy,
  children,
}: {
  label: string;
  title: string;
  copy: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="pagehead">
      <div>
        <div className="kicker">{label}</div>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {children}
    </div>
  );
}
export function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panelhead">
        <h2>{title}</h2>
      </div>
      <div className="panelbody stack">{children}</div>
    </section>
  );
}
export function Fact({ value }: { value: Datum }) {
  return (
    <div className="value">
      {value.text} <span className={"badge " + value.state}>{value.state}</span>
      <details className="source">
        <summary>
          {value.state === "unknown" ? "Source needed" : "Sample evidence"}
        </summary>
        <p>
          Fall 2027 ·{" "}
          {value.state === "unknown"
            ? "No evidence. Eligibility cannot be inferred."
            : value.state === "stale"
              ? "Fictional prior cycle. Recheck before use."
              : "Fictional example only. No official source."}
        </p>
      </details>
    </div>
  );
}
export function Preview({ title, copy }: { title: string; copy: string }) {
  return (
    <>
      <Head label="Preview only" title={title} copy={copy} />
      <Link className="button primary" href="/colleges">
        Explore sample colleges →
      </Link>
    </>
  );
}
