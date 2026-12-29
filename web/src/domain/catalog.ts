export const cycle = "Fall 2027";
export const criteria = [
  "Tuition per year",
  "Living costs per year",
  "Admission deadline",
  "Aid deadline",
  "SAT policy",
  "English proficiency",
  "Aid eligibility",
] as const;
export const costs = ["Tuition", "Living costs", "Travel", "Fees"] as const;
type Evidence =
  | { status: "missing" }
  | {
      status: "reviewed" | "stale";
      source: string;
      reviewed: string;
      sourceCycle: string;
    };
export type Datum = {
  dateISO?: string;
  localTargetDate?: string;
  clockEvidence?: {
    source: string;
    reviewed: string;
    sourceCycle: string;
    status: "reviewed" | "stale";
  };
  text: string;
  state: "known" | "unknown" | "stale" | "ineligible" | "none";
  evidence: Evidence;
};
type Coverage = Record<(typeof costs)[number], Datum>;
export type College = {
  id: string;
  publishedCosts?: Record<(typeof costs)[number], Datum>;
  publication?: {
    source: string;
    checkedOn: string;
    cycle: string;
    stale: boolean;
    version: number;
    withdrawn: boolean;
  };
  name: string;
  program: string;
  funding: Datum;
  award: string;
  coverage: Coverage | null;
  facts: [Datum, Datum, Datum, Datum, Datum, Datum, Datum];
};

const missing: Datum = {
  text: "Check with the college",
  state: "unknown",
  evidence: { status: "missing" },
};
function record(
  source: string,
  text: string,
  state: "known" | "none" | "ineligible" | "stale" = "known",
): Datum {
  const stale = state === "stale";
  return {
    text,
    state,
    evidence: {
      status: stale ? "stale" : "reviewed",
      source,
      reviewed: stale ? "20 Jun 2024" : "12 Sep 2026",
      sourceCycle: stale ? "Fall 2025" : cycle,
    },
  };
}
const tuition = (text: string) => record("Cost schedule", text);
const rule = (text: string) => record("Application guide", text);
const grant = (text: string) => record("Award terms", text);
const prior = () => record("Archived handbook", "Needs review", "stale");
type Clock = { time: string; zone: string };
function deadline(
  kind: "Admission" | "Funding",
  dateISO: string,
  clock?: Clock,
): Datum {
  const label = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(dateISO + "T00:00:00Z"));
  return {
    ...record(
      kind + " calendar",
      label +
        (clock
          ? " · " + clock.time + " " + clock.zone
          : " · time and zone unknown"),
    ),
    dateISO,
  };
}
const evening = { time: "23:59", zone: "ET" };
export const colleges: College[] = [
  {
    id: "northfield",
    name: "Northfield University",
    program: "Computer Science",
    funding: grant("Need-based aid route"),
    award: "Northfield need-based grant",
    coverage: {
      Tuition: grant("Amount varies"),
      "Living costs": grant("Amount varies"),
      Travel: missing,
      Fees: missing,
    },
    facts: [
      tuition("28,000 sample units"),
      tuition("12,000 sample units"),
      deadline("Admission", "2027-01-15", evening),
      deadline("Funding", "2027-01-05", { time: "17:00", zone: "ET" }),
      rule("Test optional"),
      rule("Score or waiver"),
      missing,
    ],
  },
  {
    id: "harbor",
    name: "Harbor College",
    program: "Data Science",
    funding: grant("Full tuition only · living costs and travel excluded"),
    award: "Harbor tuition award",
    coverage: {
      Tuition: grant("Full tuition"),
      "Living costs": grant("Excluded"),
      Travel: grant("Excluded"),
      Fees: missing,
    },
    facts: [
      tuition("34,000 sample units"),
      prior(),
      missing,
      deadline("Funding", "2027-02-20", evening),
      rule("Required"),
      missing,
      missing,
    ],
  },
  {
    id: "meadow",
    name: "Meadow Institute",
    program: "Engineering",
    funding: missing,
    award: "Funding unconfirmed",
    coverage: null,
    facts: [
      missing,
      tuition("9,000 sample units"),
      deadline("Admission", "2027-03-12"),
      missing,
      rule("Not requested"),
      prior(),
      missing,
    ],
  },
  {
    id: "cedar",
    name: "Cedar Arts College",
    program: "Humanities",
    funding: record("Aid policy", "No institutional grant", "none"),
    award: "No first-year grant",
    coverage: null,
    facts: [
      tuition("19,000 sample units"),
      tuition("10,000 sample units"),
      deadline("Admission", "2027-04-01"),
      record("Aid policy", "Not offered", "none"),
      missing,
      rule("English test required"),
      record(
        "Aid policy",
        "First-year applicants excluded from this award only",
        "ineligible",
      ),
    ],
  },
  {
    id: "pine-junction",
    name: "Pine Junction University",
    program: "Fictional first-year example",
    funding: grant("Need-based aid route"),
    award: "Pine Junction sample grant",
    coverage: {
      Tuition: missing,
      "Living costs": missing,
      Travel: missing,
      Fees: missing,
    },
    facts: [
      missing,
      missing,
      deadline("Admission", "2027-01-15"),
      deadline("Funding", "2027-01-05"),
      rule("Test optional"),
      rule("IELTS Academic at a test centre only"),
      grant(
        "International first-year applicants may apply. No award guaranteed.",
      ),
    ],
  },
];
export function evidenceNote(value: Datum) {
  const e = value.evidence;
  if (e.status === "missing")
    return "No source or review date. Ask the college before relying on this item.";
  return (
    e.source +
    " · " +
    e.sourceCycle +
    " · Sample review " +
    e.reviewed +
    "." +
    (e.status === "stale" ? " Needs fresh review before use." : "") +
    (value.clockEvidence
      ? " Closing time source: " +
        value.clockEvidence.source +
        " · " +
        value.clockEvidence.sourceCycle +
        " · Checked " +
        value.clockEvidence.reviewed +
        (value.clockEvidence.status === "stale" ? " (stale)." : ".")
      : "")
  );
}
export function filter(query: string, status: string, items = colleges) {
  return items.filter(
    (c) =>
      (!status || c.funding.state === status) &&
      [c.name, c.program]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
}
export function toggle(ids: string[], id: string, max = Infinity) {
  if (!colleges.some((c) => c.id === id)) return ids;
  return ids.includes(id)
    ? ids.filter((x) => x !== id)
    : ids.length < max
      ? [...ids, id]
      : ids;
}
export const MAX_COMPARE = 4;
export function eligible({ publication: p }: College) {
  return !p || (!p.stale && !p.withdrawn && p.cycle === cycle);
}
export function pair(ids: string[], items = colleges) {
  if (
    ids.length < 2 ||
    ids.length > MAX_COMPARE ||
    new Set(ids).size !== ids.length
  )
    return [];
  const available = items.filter(eligible);
  const rows = ids.flatMap((id) => available.filter((item) => item.id === id));
  return rows.length === ids.length && rows.every((row, i) => row.id === ids[i])
    ? rows
    : [];
}
