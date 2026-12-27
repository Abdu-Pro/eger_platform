import { NextResponse } from "next/server";
import { config, session, origin } from "@/server/student";
import { parsePlan, isExam } from "@/domain/exams";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
const deny = (status: number) =>
  NextResponse.json({ error: "Plan unavailable" }, { status, headers });
export async function POST(req: Request) {
  try {
    const c = await config();
    if (!c) return deny(503);
    if (req.headers.get("origin") !== origin || new URL(req.url).search)
      return deny(403);
    if (
      req.headers.get("content-type")?.split(";")[0] !==
        "application/x-www-form-urlencoded" ||
      !/^\d{1,3}$/.test(req.headers.get("content-length") ?? "")
    )
      return deny(400);
    const raw = await req.text();
    if (raw.length > 999) return deny(400);
    const form = new URLSearchParams(raw);
    const exam = form.get("exam");
    if (!isExam(exam) || form.size !== new Set(form.keys()).size)
      return deny(400);
    const remove = form.get("remove") === "confirmed" && form.size === 2;
    const plan = parsePlan(form);
    if (!plan && !remove) return deny(400);
    const who = await session(c);
    if (!who) return deny(401);
    const active = await who.db.rpc("eger_exam_access");
    if (active.error || active.data !== true) return deny(403);
    const result = plan
      ? await who.db.rpc("eger_save_exam", {
          p_exam: exam,
          p_target: plan.target,
          p_minutes: plan.minutes,
          p_step: plan.step,
          p_due: plan.due,
          p_done: plan.done,
        })
      : await who.db
          .from("eger_exam_plans")
          .delete()
          .eq("owner_id", who.id)
          .eq("exam", exam)
          .select("exam")
          .single();
    const ok =
      !result.error &&
      (plan ? result.data === exam : result.data?.exam === exam);
    return NextResponse.redirect(
      origin +
        "/student/tests?exam=" +
        exam +
        "&state=" +
        (ok ? (remove ? "removed" : "saved") : "failed"),
      { status: 303, headers },
    );
  } catch {
    return deny(503);
  }
}
