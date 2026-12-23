import Link from "next/link";
import { evidenceNote, type Datum } from "@/domain/catalog";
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
  const source = value.evidence.status;
  return (
    <div className="value">
      {value.state === "none" && value.text === "Not offered"
        ? null
        : value.text + " "}
      <span className={"badge " + value.state}>
        {value.state === "none" ? "Not offered" : value.state}
      </span>
      <details className="source">
        <summary>
          {source === "missing"
            ? "Source needed"
            : source === "stale"
              ? "Stale sample"
              : "Reviewed sample"}
        </summary>
        <p>
          {evidenceNote(value)} Fictional example only. No official
          verification.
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
