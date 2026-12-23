export const criteria = [
  "Tuition per year",
  "Living costs per year",
  "Admission deadline",
  "Aid deadline",
  "SAT policy",
  "English proficiency",
  "Aid eligibility",
] as const;
export type Datum = {
  text: string;
  state: "known" | "unknown" | "stale" | "ineligible" | "none";
};
const known = (text: string): Datum => ({ text, state: "known" });
const unknown: Datum = { text: "Check with the college", state: "unknown" };
export const colleges = [
  {
    id: "northfield",
    name: "Northfield University",
    program: "Computer Science",
    funding: known("Need-based aid route"),
    facts: [
      known("28,000 sample units"),
      known("12,000 sample units"),
      known("15 Jan 2027 · 23:59 ET"),
      known("05 Jan 2027 · 17:00 ET"),
      known("Test optional"),
      known("Score or waiver"),
      unknown,
    ],
  },
  {
    id: "harbor",
    name: "Harbor College",
    program: "Data Science",
    funding: known("Full tuition only · other costs excluded"),
    facts: [
      known("34,000 sample units"),
      { text: "Needs review", state: "stale" } as Datum,
      unknown,
      known("20 Feb 2027 · 23:59 ET"),
      known("Required"),
      unknown,
      unknown,
    ],
  },
  {
    id: "meadow",
    name: "Meadow Institute",
    program: "Engineering",
    funding: unknown,
    facts: [
      unknown,
      known("9,000 sample units"),
      known("12 Mar 2027 · time unknown"),
      unknown,
      known("Not requested"),
      { text: "Needs review", state: "stale" } as Datum,
      unknown,
    ],
  },
  {
    id: "cedar",
    name: "Cedar Arts College",
    program: "Humanities",
    funding: { text: "No institutional grant", state: "none" } as Datum,
    facts: [
      known("19,000 sample units"),
      known("10,000 sample units"),
      known("01 Apr 2027 · time unknown"),
      { text: "Not offered", state: "none" } as Datum,
      unknown,
      known("English test required"),
      {
        state: "ineligible",
        text: "This award excludes first-year applicants",
      } as Datum,
    ],
  },
];
export type College = (typeof colleges)[number];
export function filter(query: string, status: string) {
  return colleges.filter(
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
export function pair(ids: string[]) {
  const rows = colleges.filter((c) => ids.includes(c.id));
  return ids.length === 2 && rows.length === 2 ? rows : [];
}
