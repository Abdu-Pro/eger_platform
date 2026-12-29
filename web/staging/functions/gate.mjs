// Netlify Functions v2. The publish directory contains no preview bytes.
import { records } from "../sample.mjs";
export const config = {
  path: "/*",
  preferStatic: false,
  rateLimit: { windowSize: 60, windowLimit: 30, aggregateBy: ["ip", "domain"] },
};
const cookie = "__Host-eger-stage";
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const jwt = /^[\w-]+\.[\w-]+\.[\w-]+$/;
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Netlify-CDN-Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "X-Robots-Tag": "noindex, noarchive",
  Vary: "Cookie",
};
function reply(status, body = "", type = "text/plain", extra = {}) {
  return new Response(body, {
    status,
    headers: { ...headers, "Content-Type": type + "; charset=utf-8", ...extra },
  });
}
const sessionCookie = (token) => ({
  "Set-Cookie":
    cookie +
    "=" +
    token +
    "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
    (token ? 540 : 0),
});
const login =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private access</title><main><h1>Private access</h1><form method="post" action="/login"><p><label>Staging password <input type="password" required maxlength="128" name="password" autocomplete="current-password"></label></p><p><label>Authenticator code <input required name="code" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"></label></p><button>Sign in</button></form></main></html>';
const css =
  "body{font:1.1rem/1.6 system-ui;color:#202120;background:#fafaf6;margin:5% auto;max-width:45rem;padding:1rem}article{border-block-start:1px solid;padding-block:1rem}button{font:inherit;background:#d7fc48;color:#171819;padding:.6rem 1rem;border:1px solid;border-radius:.6rem}";
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const page = () =>
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EGER | Private rehearsal</title><link rel="stylesheet" href="/stage.css"><main><h1>EGER · Explore</h1><p>Fictional colleges · Fall 2027 · Read-only staging sample</p><form method="post" action="/logout"><button>Sign out</button></form>' +
  records
    .map(
      (r) =>
        "<article><h2>" +
        escape(r.name) +
        "</h2>Admission — " +
        escape(r.admission) +
        "<br>Aid — " +
        escape(r.aid) +
        "</article>",
    )
    .join("") +
  "</main></html>";

function provider(env, send) {
  const {
    STAGE_REF: ref,
    STAGE_KEY: key,
    STAGE_UID: id,
    STAGE_FACTOR: factor,
    STAGE_EMAIL: email,
  } = env;
  if (
    !/^[a-z]{20}$/.test(ref ?? "") ||
    !/^sb_publishable_[\w-]{18,120}$/.test(key ?? "") ||
    !uuid.test(id) ||
    !uuid.test(factor) ||
    !/^eger-[a-z0-9-]{4,60}@example\.invalid$/.test(email)
  )
    throw Error();
  const deadline = AbortSignal.timeout(9000);
  async function call(path, token, body) {
    const res = await send("https://" + ref + ".supabase.co/" + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      cache: "no-store",
      signal: path.startsWith("auth/v1/logout")
        ? AbortSignal.timeout(3000)
        : AbortSignal.any([deadline, AbortSignal.timeout(4000)]),
      headers: {
        apikey: key,
        "Content-Type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw Error();
    if (path.startsWith("auth/v1/logout")) return;
    return res.json();
  }
  const revoke = (t) => call("auth/v1/logout?scope=local", t, {});
  async function validate(t) {
    if (!jwt.test(t) || t.length > 3800) throw Error();
    const u = await call("auth/v1/user", t);
    const factors = u.factors?.filter((f) => f.status === "verified");
    if (
      u.id !== id ||
      u.email !== email ||
      !u.email_confirmed_at ||
      u.is_anonymous !== false ||
      factors?.length !== 1 ||
      factors[0].id !== factor ||
      factors[0].factor_type !== "totp"
    )
      throw Error();
    if (
      (await call("rest/v1/rpc/eger_stage_active", t, {
        expected_user: id,
        expected_factor: factor,
      })) !== true
    )
      throw Error();
  }
  async function signIn(password, code) {
    const first = await call("auth/v1/token?grant_type=password", null, {
      email,
      password,
    });
    let token = first.access_token;
    try {
      if (!jwt.test(token) || first.user?.id !== id) throw Error();
      const path = "auth/v1/factors/" + factor;
      const challenge = await call(path + "/challenge", token, {});
      if (!uuid.test(challenge.id)) throw Error();
      const verified = await call(path + "/verify", token, {
        challenge_id: challenge.id,
        code,
      });
      if (!jwt.test(verified.access_token)) throw Error();
      token = verified.access_token;
      await validate(token);
      return token;
    } catch {
      if (jwt.test(token)) await revoke(token).catch(() => {});
      throw Error();
    }
  }
  return { validate, signIn, revoke };
}

export async function handle(request, env, send) {
  try {
    const url = new URL(request.url);
    const { origin, pathname: path } = url;
    if (
      env.STAGE_MODE !== "owner-rehearsal" ||
      env.CONTEXT !== "production" ||
      !/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.netlify\.app$/.test(
        env.STAGE_ORIGIN ?? "",
      ) ||
      origin !== env.STAGE_ORIGIN ||
      url.search ||
      url.hash ||
      request.headers.get("host") !== url.host
    )
      return reply(403);
    const auth = provider(env, send);
    const tokens = (request.headers.get("cookie") ?? "")
      .split(";")
      .map((c) => c.trim())
      .filter((c) => c.startsWith(cookie + "="));
    if (tokens.length > 1) return reply(403);
    const token = tokens[0]?.slice(cookie.length + 1);
    if (request.method === "POST") {
      if (
        request.headers.get("origin") !== origin ||
        request.headers.get("sec-fetch-site") !== "same-origin"
      )
        return reply(403);
      if (path === "/logout") {
        try {
          if (token && jwt.test(token)) await auth.revoke(token);
        } catch {
          return reply(
            503,
            "Cookie cleared. Server logout unconfirmed. Close this window.",
            "text/plain",
            sessionCookie(""),
          );
        }
        return reply(303, "", "text/plain", {
          ...sessionCookie(""),
          Location: "/login",
          "Clear-Site-Data": '"cache"',
        });
      }
      if (
        path !== "/login" ||
        request.headers.get("content-type") !==
          "application/x-www-form-urlencoded" ||
        !/^\d{1,4}$/.test(request.headers.get("content-length") ?? "") ||
        Number(request.headers.get("content-length")) > 2048
      )
        return reply(403);
      const body = await request.text();
      const form = new URLSearchParams(body);
      const password = form.get("password"),
        code = form.get("code");
      if (
        body.length > 2048 ||
        form.size !== 2 ||
        !password ||
        password.length < 16 ||
        password.length > 128 ||
        !/^\d{6}$/.test(code)
      )
        return reply(403);
      const issued = await auth.signIn(password, code);
      return reply(303, "", "text/plain", {
        ...sessionCookie(issued),
        Location: "/",
      });
    }
    if (request.method !== "GET") return reply(405);
    if (path === "/login") return reply(200, login, "text/html");
    if (!["/", "/stage.css", "/api/sample"].includes(path)) return reply(404);
    if (!token)
      return path === "/"
        ? reply(303, "", "text/plain", { Location: "/login" })
        : reply(401);
    await auth.validate(token);
    if (path === "/stage.css") return reply(200, css, "text/css");
    if (path === "/api/sample")
      return reply(200, JSON.stringify(records), "application/json");
    return reply(200, page(), "text/html");
  } catch {
    return reply(
      403,
      "Access unavailable. Return to /login.",
      "text/plain",
      sessionCookie(""),
    );
  }
}
export default async function gate(request, context) {
  return handle(
    request,
    {
      ...process.env,
      CONTEXT:
        context?.deploy?.published === true
          ? context.deploy.context
          : undefined,
    },
    fetch,
  );
}
