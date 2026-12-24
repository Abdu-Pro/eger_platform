import { NextResponse } from "next/server";
import {
  config,
  session,
  origin,
  cookie,
  login,
  logout,
  mutate,
} from "@/server/student";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function deny(status: number) {
  return NextResponse.json(
    {
      authenticated: false,
      error: status === 503 ? "auth_unavailable" : "request_denied",
    },
    { status, headers },
  );
}
function go(path: string) {
  return NextResponse.redirect(origin + path, { status: 303, headers });
}
export async function GET() {
  try {
    const c = await config();
    if (!c) return deny(503);
    return (await session(c))
      ? NextResponse.json({ authenticated: true }, { headers })
      : deny(401);
  } catch {
    return deny(503);
  }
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
      !/^\d{1,3}$/.test(req.headers.get("content-length") ?? "")
    )
      return deny(400);
    const body = new URLSearchParams(await req.text());
    if (body.size !== new Set(body.keys()).size) return deny(400);
    const action = body.get("action");
    if (action === "logout" && body.size === 1) {
      const ok = await logout(c).catch(() => false);
      const res = go(ok ? "/sign-in?state=out" : "/sign-in?state=unconfirmed");
      res.cookies.delete(cookie);
      return res;
    }
    if (action === "login") {
      if (body.size !== 2) return deny(400);
      const label = body.get("student");
      if (label !== "a" && label !== "b") return deny(400);
      const s = await login(c, label);
      if (!s) return go("/sign-in?state=failed");
      const res = go("/student");
      res.cookies.set(cookie, s.access_token, {
        httpOnly: true,
        sameSite: "strict",
        path: "/",
        maxAge: Math.min(900, s.expires_in),
      });
      return res;
    }
    const who = await session(c);
    if (!who) return go("/sign-in?state=expired");
    return go(
      (await mutate(who, body))
        ? "/student?state=saved"
        : "/student?state=failed",
    );
  } catch {
    return deny(503);
  }
}

// Logout is a same-origin form POST. Preserve the unavailable preview contract.
export async function DELETE() {
  return deny((await config()) ? 405 : 503);
}
