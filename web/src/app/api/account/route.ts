import { NextResponse } from "next/server";
import { config, client, session, cookie, origin } from "@/server/student";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
function reject(status: number) {
  return NextResponse.json({ error: "unavailable" }, { status, headers });
}
function result(state: string) {
  return NextResponse.redirect(origin + "/account?state=" + state, {
    status: 303,
    headers,
  });
}

// Single disposable process, one fixed synthetic account. No IP or email tracking.
const attempts = new Map<string, number[]>();
function allowed(group: string, max: number) {
  const now = Date.now();
  const recent = (attempts.get(group) ?? []).filter((t) => now - t < 60000);
  if (recent.length >= max) return false;
  attempts.set(group, [...recent, now]);
  return true;
}

export async function POST(req: Request) {
  try {
    const c = await config();
    if (!c) return reject(503);
    if (req.headers.get("origin") !== origin || new URL(req.url).search)
      return reject(403);
    if (
      req.headers.get("content-type")?.split(";")[0] !==
        "application/x-www-form-urlencoded" ||
      !/^\d{1,3}$/.test(req.headers.get("content-length") ?? "")
    )
      return reject(400);
    const form = new URLSearchParams(await req.text());
    const exact = (...fields: string[]) =>
      form.size === fields.length + 1 && fields.every((k) => form.has(k));
    const action = form.get("action");
    const password = form.get("password") ?? "";
    const current = form.get("current") ?? "";
    const proof = form.get("proof") ?? "";
    const strong =
      password.length >= 16 &&
      password.length <= 64 &&
      /^[\x21-\x7e]+$/.test(password);
    const email = c.email("c");
    const auth = client(c).auth;
    if (action === "register" || action === "request") {
      if (action === "register" ? !exact("password") : !exact())
        return reject(400);
      if (action === "register" && !strong) return result("weak");
      if (!allowed("mail", 5)) return result("limit");
      // No address or redirect can be supplied by the requester.
      const { error } =
        action === "register"
          ? await auth.signUp({ email, password })
          : await auth.resetPasswordForEmail(email);
      if (error && (!error.status || error.status >= 500))
        return result("offline");
      return result("sent");
    }
    if (action === "signin") {
      if (!exact("password")) return reject(400);
      if (!allowed("signin", 5)) return result("limit");
      if (!strong) return result("failed");
      const { data, error } = await auth.signInWithPassword({
        email,
        password,
      });
      if (
        error ||
        !data.session ||
        data.user?.email !== email ||
        !data.user.email_confirmed_at
      )
        return result("failed");
      const res = NextResponse.redirect(origin + "/student", {
        status: 303,
        headers,
      });
      res.cookies.set(cookie, data.session.access_token, {
        path: "/",
        httpOnly: true,
        sameSite: "strict",
        maxAge: Math.min(900, data.session.expires_in),
      });
      return res;
    }
    if (action === "change") {
      if (!exact("current", "password")) return reject(400);
      const who = await session(c);
      if (who?.label !== "c") return reject(403);
      if (!allowed("change", 4)) return result("limit");
      if (!strong || current === password) return result("weak");
      const { data, error } = await auth.signInWithPassword({
        email,
        password: current,
      });
      if (error || !data.session || data.user.id !== who.id)
        return result("failed");
    } else if (action === "confirm" || action === "reset") {
      if (action === "confirm" ? !exact("proof") : !exact("proof", "password"))
        return reject(400);
      if (!allowed("verify", 8)) return result("limit");
      if (action === "reset" && !strong) return result("weak");
      if (!/^[a-f0-9]{40,128}$/i.test(proof)) return result("invalid");
      const { data, error } = await auth.verifyOtp({
        type: action === "confirm" ? "signup" : "recovery",
        token_hash: proof,
      });
      if (
        error ||
        !data.session ||
        data.user?.email !== email ||
        !data.user.email_confirmed_at
      )
        return result("invalid");
      if (action === "confirm") {
        await auth.signOut({ scope: "local" });
        return result("confirmed");
      }
    } else return reject(400);

    // The only sessions used for credential updates are fresh reauthentication
    // or a verified one-use recovery grant. Neither leaves the server.
    const update = await auth.updateUser({ password });
    const revoked = await auth.signOut({
      scope: update.error ? "local" : "global",
    });
    const res = result(
      update.error ? "failed" : revoked.error ? "uncertain" : "updated",
    );
    res.cookies.delete(cookie);
    return res;
  } catch {
    return result("offline");
  }
}
