import { closingInstant, eatLabel } from "./evidence.ts";
export const exams = {
  sat: "SAT",
  toefl: "TOEFL iBT",
  ielts: "IELTS Academic",
  det: "Duolingo English Test",
};
export const actions = {
  verify: "Verify policy and score receipt",
  device: "Check equipment and access",
  baseline: "Try a free baseline",
  practice: "Practice one skill",
  review: "Review mistakes",
};
export type Exam = keyof typeof exams;
export type ExamPlan = {
  exam: Exam;
  target: string | null;
  minutes: number;
  step: keyof typeof actions;
  due: string;
  done: boolean;
};
export const isExam = (key: unknown): key is Exam =>
  typeof key === "string" && Object.hasOwn(exams, key);
export const todayEAT = (date: Date) => eatLabel(date).slice(0, 10);
export const dateOK = (v: string) =>
  /^20(2[6-9]|3[0-5])-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
export function parsePlan(f: URLSearchParams): ExamPlan | null {
  const exam = f.get("exam"),
    target = f.get("target"),
    minutes = f.get("minutes"),
    step = f.get("step"),
    due = f.get("due"),
    done = f.get("done");
  if (
    f.size !== 6 ||
    !isExam(exam) ||
    target === null ||
    (target !== "" && !dateOK(target)) ||
    !minutes ||
    !/^[0-9]{1,3}$/.test(minutes) ||
    +minutes > 600 ||
    !step ||
    !Object.hasOwn(actions, step) ||
    !due ||
    !dateOK(due) ||
    (done !== "yes" && done !== "no")
  )
    return null;
  return {
    exam,
    target: target || null,
    minutes: +minutes,
    step: step as ExamPlan["step"],
    due,
    done: done === "yes",
  };
}
export function schedule(
  target: string | null,
  minutes: number,
  today: string,
  verified: boolean,
) {
  const days = target ? (Date.parse(target) - Date.parse(today)) / 86400000 : 0;
  if (
    !target ||
    !dateOK(target) ||
    !dateOK(today) ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 600 ||
    days <= 0
  )
    return {
      sessions: [],
      note: "Verify the requirement first. Set a future personal date and a positive weekly budget before scheduling practice.",
    };
  const check = verified ? 0 : Math.min(30, Math.ceil(minutes / 3));
  const left = minutes - check;
  const review = days > 7 ? Math.min(Math.floor(minutes / 3), left) : 0;
  const skill = left - review;
  const sessions = [
    ["Check policy", check],
    ["Skill work", Math.ceil(skill / 2)],
    ["Skill work", Math.floor(skill / 2)],
    ["Review", review],
  ] as const;
  return {
    sessions: sessions.filter(([, n]) => n > 0),
    note:
      (verified ? "" : "Confirm the exact format and receipt date first. ") +
      (days <= 7
        ? "Use short sessions in the remaining days."
        : days <= 21
          ? "Start with a baseline. Revisit mistakes at week’s end."
          : "Space sessions across the week. Repeat weekly, moving verified check time to skill work. Reserve a separate uninterrupted block for a full practice test."),
  };
}
export const sittings = [
  ["2027-03-06", "2027-02-19", "2027-02-23", "2027-03-19"],
  ["2027-05-01", "2027-04-16", "2027-04-20", "2027-05-14"],
  ["2027-06-05", "2027-05-21", "2027-05-25", "2027-06-21"],
] as const;
export function registration(date: string) {
  const at = closingInstant(date, "23:59", "America/New_York");
  return at ? eatLabel(at) : "Verify time";
}
export function receipt(release: string, cutoff?: string) {
  if (!cutoff || !dateOK(cutoff) || !dateOK(release))
    return "Score receipt unknown. Ask the college for the last accepted sitting and delivery rule.";
  return release > cutoff
    ? "Timing conflict. Ask about later reports or another accepted option."
    : "Allow time for delivery. Release alone cannot confirm receipt.";
}
