import {
  cycle,
  criteria,
  eligible,
  type College,
  type Datum,
} from "./catalog.ts";
import { pathways, urls } from "./resources.ts";

function value(d: Datum) {
  const e = d.evidence;
  if (
    e.status !== "reviewed" ||
    e.sourceCycle !== cycle ||
    d.state === "stale" ||
    d.state === "unknown" ||
    (d.clockEvidence &&
      (d.clockEvidence.status !== "reviewed" ||
        d.clockEvidence.sourceCycle !== cycle))
  )
    return "Unknown · verify online";
  return (
    d.text +
    " · checked " +
    e.reviewed +
    (d.clockEvidence ? " · clock checked " + d.clockEvidence.reviewed : "")
  );
}

export function reading(items: College[], connected: boolean, now: Date) {
  const lines = [
    "EGER public reading · v1 · FICTIONAL colleges · " + cycle,
    "Generated UTC " + now.toISOString(),
    "STALE after " +
      new Date(now.getTime() + 86400000).toISOString() +
      " UTC or whenever a source changes.",
    "Static copy. Reconnect and replace this file before relying on any claim. Withdrawals cannot update old copies.",
    "Online only: check sources, compare, save and edit plans. Delete old copies from Downloads and Trash.",
    "Unknown does not mean ineligible. Full tuition does not cover every expense. Never assume an award.",
  ];
  const rows = items.filter(
    (c) => eligible(c) && (connected ? !!c.publication : !c.publication),
  );
  if (!rows.length) lines.push("No current fictional colleges available.");
  for (const c of rows) {
    lines.push(
      "",
      c.name,
      c.publication
        ? "Reviewed fictional revision " +
            c.publication.version +
            " · " +
            c.publication.checkedOn
        : "Sample evidence only",
      ...criteria.map((key, i) => key + " — " + value(c.facts[i])),
      "Funding — " + value(c.funding),
    );
  }
  lines.push(
    "",
    "Exam starting points · provider guidance checked 27 Dec 2026. Recheck local availability, costs and rules online.",
  );
  const titles = {
    sat: "SAT",
    toefl: "TOEFL iBT",
    ielts: "IELTS Academic",
    det: "Duolingo English Test",
  };
  (Object.keys(pathways) as (keyof typeof pathways)[]).forEach((key) => {
    const [issuer, lesson, context, links] = pathways[key];
    lines.push("", titles[key] + " · " + issuer, lesson, context);
    for (const [id, label] of links) lines.push(label + " — " + urls[id]);
  });
  return (
    lines
      .map((line) => line.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " "))
      .join("\n") + "\n"
  );
}
