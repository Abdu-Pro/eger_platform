import { NextResponse } from "next/server";
import { config, cookie, origin, session } from "@/server/student";
import { deleteTestAccount, exportData, removeApplication } from "@/server/privacy";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const reject = (status: number) => NextResponse.json({ error: "privacy_request_denied" }, { status, headers });
const go = (state: string) => NextResponse.redirect(origin + "/student/privacy?state=" + state, { status: 303, headers });
// Fixed synthetic C only, per-process limiter. Not a production abuse control.
let attempts: number[] = [];
function allowed() {
  const now = Date.now();
  attempts = attempts.filter((t) => now-t < 60000);
  if (attempts.length >= 5) return false;
  attempts.push(now);
  return true;
}
export async function POST(req: Request) {
  try {
    const c = await config();
    if (!c) return reject(503);
    if (req.headers.get("origin") !== origin || new URL(req.url).search)
      return reject(403);
    if (req.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded"
      || !/^\d{1,3}$/.test(req.headers.get("content-length") ?? "")) return reject(400);
    const raw = await req.text();
    if (raw.length > 999) return reject(400);
    const form = new URLSearchParams(raw);
    if (form.size !== new Set(form.keys()).size) return reject(400);
    const exact = (...fields: string[]) => form.size === fields.length+1 && fields.every((f)=>form.has(f));
    const who = await session(c);
    if (!who) return reject(401);
    switch(form.get("action")) {
      case "export":
        if (!exact()) return reject(400);
        return NextResponse.json(await exportData(who), {
          headers: { ...headers, "Content-Disposition": 'attachment; filename="eger-test-account-export.json"' },
        });
      case "remove":
        if (!exact("college","cycle","confirm") || form.get("confirm") !== "remove") return reject(400);
        return go(await removeApplication(who, form.get("college")!, form.get("cycle")!) ? "removed" : "failed");
      case "delete":
        if (who.label !== "c") return reject(403);
        if (!exact("password","confirm") || form.get("confirm") !== "DELETE TEST ACCOUNT")
          return reject(400);
        if (!allowed()) return go("limit");
        if (!(await deleteTestAccount(c, who, form.get("password")!))) return go("failed");
        const done = NextResponse.redirect(origin + "/sign-in?state=deleted", {status:303,headers});
        done.cookies.delete(cookie);
        return done;
      default:
        return reject(400);
    }
  } catch {
    return reject(503);
  }
}
