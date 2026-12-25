import { colleges, cycle, type College, type Datum } from "./catalog.ts";
export type Track = "admission" | "funding";
export type Application = {
  id: string;
  cycle: string;
  completed: string[];
  targets: Record<Track, string>;
};
export type Action = { id: string; cycle: string } & (
  | { kind: "start" | "remove" }
  | { kind: "toggle"; task: string }
  | { kind: "date"; track: Track; date: string }
);
export function tasksFor(c: College, track: Track) {
  if (track === "admission")
    return [
      {
        key: "route",
        label: "Confirm the admission route",
        hint:
          c.facts[2].state === "unknown"
            ? "Ask for the application deadline."
            : "Confirm the deadline and required documents.",
      },
      {
        key: "english",
        label: "Verify English requirements",
        hint:
          c.facts[5].state === "known"
            ? c.facts[5].text
            : "Request current test and waiver rules.",
      },
      {
        key: "sat",
        label: "Review the SAT policy",
        hint:
          c.facts[4].state === "known"
            ? c.facts[4].text
            : "Ask whether scores are required.",
      },
    ];
  if (c.funding.state === "none" && !c.publication)
    return [
      {
        key: "alternatives",
        label: "Review other funding options",
        hint: "This sample grant is unavailable. Other awards have not been assessed.",
      },
    ];
  return [
    {
      key: "eligibility",
      label: "Confirm aid eligibility",
      hint:
        c.funding.state === "unknown"
          ? "Ask whether funding exists for this cycle."
          : "Check the rules for first-year applicants.",
    },
    {
      key: "coverage",
      label: "Check uncovered costs",
      hint: "Review living costs, fees and travel separately from tuition.",
    },
    {
      key: "aid-date",
      label: "Verify the funding deadline",
      hint: "Confirm any separate forms and the closing time.",
    },
  ];
}
export function validTarget(value: string) {
  if (value === "") return true;
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
export function targetNote(target: string, due: Datum) {
  if (!validTarget(target)) return "Choose a valid calendar date.";
  if (due.state === "none")
    return "No award deadline applies. Use this as a reminder for other options.";
  if (!due.dateISO)
    return "Deadline unknown. Confirm it before relying on your target.";
  if (!target) return "Choose a date for your own reminder.";
  const comparisonDate=due.localTargetDate??due.dateISO;
  if (target > comparisonDate)
    return "Your target is after the college date. Consider an earlier reminder.";
  if (target === comparisonDate)
    return due.localTargetDate ? "Same Ethiopian calendar day as the college deadline. Check the precise EAT closing time." : "Same day as the college deadline. Check the closing time and time zone.";
  return "Personal reminder only. The college deadline stays unchanged.";
}
export function update(plans: Application[], action: Action): Application[] {
  const item = colleges.find((c) => c.id === action.id);
  if (!item || action.cycle !== cycle) return plans;
  const found = plans.find(
    (p) => p.id === action.id && p.cycle === action.cycle,
  );
  if (action.kind === "start")
    return found
      ? plans
      : [
          ...plans,
          {
            id: item.id,
            cycle,
            completed: [],
            targets: { admission: "", funding: "" },
          },
        ];
  if (!found) return plans;
  if (action.kind === "remove") return plans.filter((p) => p !== found);
  if (action.kind === "date" && validTarget(action.date))
    return plans.map((p) =>
      p === found
        ? { ...p, targets: { ...p.targets, [action.track]: action.date } }
        : p,
    );
  if (
    action.kind === "toggle" &&
    [...tasksFor(item, "admission"), ...tasksFor(item, "funding")].some(
      (t) => t.key === action.task,
    )
  ) {
    const tasks = found.completed;
    const completed = tasks.includes(action.task)
      ? tasks.filter((k) => k !== action.task)
      : [...tasks, action.task];
    return plans.map((p) => (p === found ? { ...p, completed } : p));
  }
  return plans;
}
export function summary(item: College, plan: Application) {
  const tasks = [...tasksFor(item, "admission"), ...tasksFor(item, "funding")];
  const open = tasks.filter((t) => !plan.completed.includes(t.key));
  const count = tasks.length - open.length;
  return {
    count,
    total: tasks.length,
    next: open[0]?.label,
    status: !count
      ? "Draft"
      : open.length
        ? "In progress"
        : "Checklist complete",
  };
}
