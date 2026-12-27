import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { config, login, origin } from "@/server/student";
import {
  staffCookie,
  staffIdentity,
  staffMutation,
  staffPath,
  isRole,
  verifyStaff,
} from "@/server/staff";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function deny(status: number) {
  return NextResponse.json(
    { error: "staff_access_denied" },
    { status, headers },
  );
}
function go(state: string) {
  return NextResponse.redirect(origin + staffPath + "?state=" + state, {
    status: 303,
    headers,
  });
}
function setSession(
  res: NextResponse,
  s: { access_token: string; expires_in: number },
) {
  res.cookies.set(staffCookie, s.access_token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: Math.min(120, s.expires_in),
  });
  return res;
}
export async function POST(req: Request) {
  try {
    const c = await config();
    if (!c) return deny(503);
    if (req.headers.get("origin") !== origin || new URL(req.url).search)
      return deny(403);
    if (
      req.headers.get("content-type")?.split(";")[0] !==
        "application/x-www-form-urlencoded" ||
      !/^\d{1,4}$/.test(req.headers.get("content-length") ?? "") ||
      Number(req.headers.get("content-length")) > 9500
    )
      return deny(400);
    const body = new URLSearchParams(await req.text());
    if (body.size !== new Set(body.keys()).size) return deny(400);
    const action = body.get("action");
    if (action === "login" && body.size === 2) {
      const role = body.get("fixture");
      if (!isRole(role)) return deny(400);
      const s = await login(c, role);
      return s ? setSession(go("mfa"), s) : go("failed");
    }
    if (action === "logout" && body.size === 1) {
      const token = (await cookies()).get(staffCookie)?.value;
      const confirmed = token && token.length <= 3800
        ? await fetch("http://127.0.0.1:54321/auth/v1/logout?scope=local", {
            method: "POST",
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(8000),
            headers: { apikey: c.key, Authorization: "Bearer " + token },
          }).then((r) => r.ok).catch(() => false)
        : false;
      const res = go(confirmed ? "out" : "unconfirmed");
      res.cookies.delete(staffCookie);
      return res;
    }
    const who = await staffIdentity(c);
    if (!who) return deny(401);
    if (action === "verify" && body.size === 2) {
      const code = body.get("code");
      if (!code || !/^\d{6}$/.test(code) || who.role) return deny(400);
      const s = await verifyStaff(c, who.token, who.factor, code);
      return s ? setSession(go("verified"), s) : go("failed");
    }
    if (!who.role) return deny(403);
    const outcome = await staffMutation(who, body);
    return go(outcome === "stale" ? "stale" : outcome ? "saved" : "failed");
  } catch {
    return deny(503);
  }
}
