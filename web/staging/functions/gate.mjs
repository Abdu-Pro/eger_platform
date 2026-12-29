// Netlify Functions v2. The publish directory contains no preview bytes.
import { records } from "../sample.mjs";
import { html, css } from "../view.generated.mjs";
import { provider } from "../../src/domain/owner-provider.mjs";
export const config = {
  path: "/*",
  preferStatic: false,
  rateLimit: { windowSize: 60, windowLimit: 30, aggregateBy: ["ip", "domain"] },
};
const cookie = "__Host-eger-stage";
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
    return reply(200, html, "text/html");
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
