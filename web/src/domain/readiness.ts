type Claim = { key: string; kind: string; checked_on: string; date?: string };
// Display advice only. The private RPC owns validation and permissions.
type Input = { college: string; latest: boolean; fresh: boolean; state: string; claims: Claim[] };

const REQUIRED = ["admission", "aid", "sat", "english", "aid_route", "aid_eligibility", "coverage",
  "aid_process", "tuition", "housing", "food", "fees", "travel"];
const DATED = ["calendar", "applicant_local", "override"];
const DAY_MS = 86_400_000;

function dayNumber(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time / DAY_MS;
}

const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

function validClaim(c: Claim): boolean {
  if (!c || typeof c.key !== "string" || typeof c.kind !== "string") return false;
  if (dayNumber(c.checked_on) === null) return false;
  const allowed = ["unknown", "conflict"];
  if (["admission", "aid"].includes(c.key)) {
    allowed.push(...DATED);
    if (c.key === "aid") allowed.push("relative_offer");
  } else if (["tuition","housing","food","fees","travel"].includes(c.key)) {
    allowed.push("historical_cost", "current_cost");
  } else allowed.push("note");
  return allowed.includes(c.kind) && (DATED.includes(c.kind) ? dayNumber(c.date) !== null && c.date! >= "2026-08-01" && c.date! <= "2027-08-31" : c.date === undefined);
}

export function readiness(d: Input, today: string) {
  const now = dayNumber(today);
  if (now === null || !d || typeof d.latest !== "boolean" || typeof d.fresh !== "boolean" ||
      typeof d.state !== "string" || !Array.isArray(d.claims) || !d.claims.every(validClaim)) {
    return { fresh: false, oldest: null, recheck: null, holds: ["malformed input"], unknown: [],
      historical: [], timing: [], next: "Hold: correct malformed input before review." };
  }
  const holds: string[] = [];
  const count = (key: string) => d.claims.filter((c) => c.key === key).length;
  for (const key of REQUIRED) {
    if (count(key) !== 1) holds.push(`${key}: required exactly once`);
  }
  if (count("conditions") > 1) holds.push("conditions: allowed at most once");
  if (d.claims.some((c) => c.key !== "conditions" && !REQUIRED.includes(c.key))) {
    holds.push("unexpected claim key");
  }
  const checked = d.claims.map((c) => dayNumber(c.checked_on)!);
  const oldest = checked.length ? Math.min(...checked) : null;
  const future = checked.some((day) => day > now);
  const expired = oldest !== null && now - oldest > 90;
  const fresh = d.fresh && oldest !== null && !future && !expired;
  if (!d.fresh) holds.push("database evidence check failed");
  if (future) holds.push("check date in the future");
  if (expired) holds.push("data expired");
  if (!d.latest) holds.push("noncurrent revision");
  if (d.state === "return") holds.push("revision returned");
  if (!["pending", "return", "approve", "rehearsed"].includes(d.state)) holds.push("unknown review state");
  for (const c of d.claims) {
    if (c.kind === "conflict") holds.push(c.key + " conflict");
    if (c.kind === "unknown" && ["admission", "aid", "sat", "english", "aid_eligibility"].includes(c.key))
      holds.push(c.key + " needs verification");
  }

  const timing: string[] = [];
  for (const c of d.claims.filter((c) => c.key === "admission" || c.key === "aid")) {
    if (c.kind === "relative_offer") {
      timing.push(`${c.key}: relative to offer; no calendar day assessed`);
    } else if (DATED.includes(c.kind) && dayNumber(c.date)! <= now) {
      timing.push(`${c.key}: caution, stated day is today or passed; closure not inferred`);
    }
  }
  const fixture = d.college === "qa-pilot";
  if (!fixture && d.state !== "pending") holds.push("invalid real draft status");
  const status = !fixture ? "Independent human review required. Real decisions disabled."
    : d.state === "approve" ? "Synthetic review recorded, rehearsal only."
    : d.state === "rehearsed" ? "Private rehearsal recorded. No publication."
    : "Pending independent review.";
  return {
    fresh,
    oldest: oldest === null ? null : isoDay(oldest),
    recheck: oldest === null ? null : isoDay(oldest + 90),
    holds,
    unknown: d.claims.filter((c) => c.kind === "unknown").map((c) => c.key),
    historical: d.claims.filter((c) => c.kind === "historical_cost").map((c) => c.key),
    timing,
    next: `${holds.length ? "Hold for correction." : status}${timing.length ? " Check timing before use." : ""} Unknown and historical figures are not current estimates.`,
  };
}
