// Shared presentation only. No client state, navigation, provider or storage access.
import type { ReactNode } from "react";
export type CollegeRowProps = {
  name: string;
  title: ReactNode;
  program: string;
  stale?: boolean;
  funding: ReactNode;
  admission: string;
  eligibility: ReactNode;
  aid: string;
  actions?: ReactNode;
};
export function CollegeRow({ name, title, program, stale, funding, admission, eligibility, aid, actions }: CollegeRowProps) {
  return (
    <article className="college-row panel">
      <div className="initial" aria-hidden>{name[0]}</div>
      <div>
        <h2>{title}</h2>
        {stale && <p className="notice">Stale record. Verify again.</p>}
        <div className="meta">{program} · Fall 2027</div>
        <div className="facts">
          <div><small>Funding</small>{funding}</div>
          <span><small>Admission deadline</small>{admission}</span>
        </div>
        <div className="facts">
          <div><small>International aid eligibility</small>{eligibility}</div>
          <span><small>Aid deadline</small>{aid}</span>
        </div>
      </div>
      {actions && <div className="row-actions">{actions}</div>}
    </article>
  );
}

export function FactView({ text, state, source, note }: {text:string;state:"known"|"unknown"|"stale"|"ineligible"|"none";source:"missing"|"reviewed"|"stale";note:string}) {
  return <div className="value">
    {state === "none" && text === "Not offered" ? null : text+" "}
    <span className={"badge "+state}>{state === "none" ? "Not offered" : state}</span>
    <details className="source"><summary>{source === "missing" ? "Source needed" : source === "stale" ? "Stale sample" : "Reviewed sample"}</summary>
      <p>{note} Fictional example only. No official verification.</p>
    </details>
  </div>;
}
