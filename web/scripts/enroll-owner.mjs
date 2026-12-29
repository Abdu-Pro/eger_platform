import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

// Self-contained browser code. No SDK persistence, third-party scripts or form submission.
function enroll(base) {
  const byId = (id) => document.getElementById(id);
  const email = "eger-owner@example.invalid";
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  let token = "",
    key = "",
    uid = "",
    factor = "",
    busy = false,
    closed = false;
  let stage = "Local input",
    detail = "";
  const deadline = Date.now() + 300000;
  const status = (message) => {
    byId("status").textContent = message;
  };
  function wipe() {
    byId("qr").removeAttribute("src");
    for (const input of document.querySelectorAll("input")) input.value = "";
    byId("begin").hidden = byId("verify").hidden = byId("cancel").hidden = true;
  }
  async function api(path, body) {
    if (closed || Date.now() >= deadline) throw Error();
    const requestKey = key;
    detail = "Network or browser blocked the request. Delivery unconfirmed.";
    const r = await fetch(base + path, {
      method: body ? "POST" : "GET",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    detail = "HTTP " + r.status + ".";
    if (!r.ok) throw Error();
    detail = "Unexpected response.";
    const data = await r.json();
    detail = "Response check failed.";
    if (closed) {
      if (data?.access_token)
        await endSession(requestKey, data.access_token).catch(() =>
          status(
            "Late session logout unconfirmed. Revoke fixture sessions in Auth.",
          ),
        );
      throw Error();
    }
    return data;
  }
  async function endSession(apikey, t) {
    const response = await fetch(base + "/auth/v1/logout?scope=local", {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { apikey, authorization: "Bearer " + t },
      keepalive: true,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error();
  }
  async function finish(message) {
    if (closed) return;
    closed = true;
    wipe();
    clearTimeout(timer);
    status("Closing the enrollment session…");
    const active = token ? endSession(key, token) : null;
    token = key = "";
    if (active) {
      try {
        await active;
      } catch {
        message +=
          " Session logout unconfirmed. Revoke this fixture’s sessions in Auth.";
      }
    }
    status(message);
  }
  const timer = setTimeout(
    () => finish("Expired. Check the fixture in Auth before retrying."),
    300000,
  );
  window.addEventListener("pagehide", () => {
    wipe();
    void finish("Closed.");
  });
  byId("cancel").onclick = () =>
    finish("Stopped. Inspect any pending factor in Auth before retrying.");
  function action(id, fn) {
    byId(id).onclick = async () => {
      if (busy || closed) return;
      busy = true;
      byId(id).disabled = true;
      byId("cancel").disabled = true;
      try {
        await fn();
      } catch {
        await finish(
          "Enrollment stopped. " +
            stage +
            ". " +
            detail +
            " Check sessions and factors before retrying. No factor was removed.",
        );
      } finally {
        busy = false;
        byId("cancel").disabled = false;
      }
    };
  }
  function identity(user) {
    if (
      user.id !== uid ||
      user.email !== email ||
      user.is_anonymous !== false ||
      !user.email_confirmed_at
    )
      throw Error();
  }
  action("start", async () => {
    key = byId("key").value.trim();
    uid = byId("uid").value.trim().toLowerCase();
    const password = byId("pw").value;
    const problem = !/^sb_publishable_[\w-]{18,120}$/.test(key)
      ? "Use the complete publishable key, without quotes or masking."
      : !uuid.test(uid)
        ? "Use the fixture user UUID, including hyphens."
        : password.length < 16 || password.length > 128
          ? "The fixture password must be 16 to 128 characters. Use the existing password unchanged."
          : "";
    if (problem) {
      key = uid = "";
      for (const input of document.querySelectorAll("input")) input.value = "";
      status(
        "Local input. " +
          problem +
          " No request sent. Re-enter the fields here.",
      );
      byId("start").disabled = false;
      byId("key").focus();
      return;
    }
    wipe();
    stage = "Sign-in";
    status("Checking the synthetic account…");
    const session = await api("/auth/v1/token?grant_type=password", {
      email,
      password,
    });
    token = session.access_token;
    if (!token) throw Error();
    stage = "Fixture identity";
    identity(session.user);
    const user = await api("/auth/v1/user");
    identity(user);
    if ((user.factors ?? []).length) {
      detail = "Existing factor detected. Do not re-enroll.";
      throw Error();
    }
    stage = "Factor enrollment";
    const enrollment = await api("/auth/v1/factors", {
      factor_type: "totp",
      friendly_name: "EGER staging owner",
    });
    if (
      closed ||
      !uuid.test(enrollment.id) ||
      !enrollment.totp.qr_code.includes("<svg")
    )
      throw Error();
    factor = enrollment.id;
    stage = "QR display";
    detail = "Image could not be displayed.";
    const img = byId("qr");
    img.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(enrollment.totp.qr_code);
    await img.decode();
    if (closed) {
      wipe();
      return;
    }
    byId("verify").hidden = byId("cancel").hidden = false;
    status(
      "Scan privately with your authenticator. Do not save or share the QR image.",
    );
    byId("code").focus();
  });
  action("confirm", async () => {
    stage = "Code format";
    detail = "Six digits required.";
    const code = byId("code").value;
    wipe();
    if (!/^\d{6}$/.test(code)) throw Error();
    status("Verifying…");
    const path = "/auth/v1/factors/" + factor;
    stage = "Authenticator challenge";
    const challenge = await api(path + "/challenge", {});
    if (!uuid.test(challenge.id)) throw Error();
    stage = "Authenticator verification";
    const verified = await api(path + "/verify", {
      challenge_id: challenge.id,
      code,
    });
    if (!verified.access_token) throw Error();
    token = verified.access_token;
    stage = "Verified factor check";
    const user = await api("/auth/v1/user");
    identity(user);
    const factors = user.factors;
    if (
      factors?.length !== 1 ||
      factors[0].id !== factor ||
      factors[0].factor_type !== "totp" ||
      factors[0].status !== "verified"
    )
      throw Error();
    if (
      (await api("/rest/v1/rpc/eger_stage_active", {
        expected_user: uid,
        expected_factor: factor,
      }).catch(() => false)) !== true
    )
      return finish(
        "Authenticator verified. RPC unavailable or denied. Keep staging off. Do not re-enroll. Privately retain factor ID " +
          factor +
          ".",
      );
    await finish(
      "Verified. Set STAGE_FACTOR privately to " +
        factor +
        ". Close this window.",
    );
  });
}

export function serve(ref) {
  if (
    createHash("sha256").update(ref).digest("hex") !==
    "acb54cd0b25cf78ccfce94774999794ded5440cd5e2d3d8471737db58fc4f656"
  )
    throw Error("Wrong staging project");
  const base = "https://" + ref + ".supabase.co";
  const nonce = randomBytes(24).toString("hex");
  let used = false;
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Connection", "close");
    if (
      used ||
      req.headers.host !== "127.0.0.1:" + server.address().port ||
      req.url !== "/" ||
      req.method !== "GET" ||
      req.headers["sec-fetch-site"] !== "none" ||
      req.headers["sec-fetch-dest"] !== "document"
    ) {
      res.writeHead(403);
      res.end();
      return;
    }
    used = true;
    server.close();
    res.writeHead(200, {
      "Content-Type": "text/html;charset=utf-8",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Content-Security-Policy":
        "default-src 'none';frame-ancestors 'none';form-action 'none';base-uri 'none';img-src data:;connect-src " +
        base +
        ";script-src 'nonce-" +
        nonce +
        "';style-src 'nonce-" +
        nonce +
        "'",
    });
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Private EGER enrollment</title>
<style nonce="${nonce}">body{max-width:36rem;margin:5% auto;padding:1rem;font:1rem/1.6 system-ui;color:#212321;background:#fafaf6}input,button{font:inherit;padding:.5rem;margin-block:.4rem}input{display:block;width:95%}button{background:#ddfa64;border:1px solid;border-radius:.4rem}#status{overflow-wrap:anywhere}img{max-width:100%}</style>
<main><h1>EGER · Owner enrollment</h1><p>One synthetic fixture · eger-owner@example.invalid<br>Project ${ref} · Five minutes</p>
<p id="status" role="status">Use a private window. Never enter your dashboard password.</p>
<section id="begin"><label>Publishable key<input id="key" autocomplete="off" spellcheck="false"></label>
<label>Fixture user UUID<input id="uid" autocomplete="off" spellcheck="false"></label>
<label>Fixture password<input id="pw" type="password" autocomplete="off" aria-describedby="limits"></label>
<p id="limits">Use the existing synthetic fixture password (16 to 128 characters). Never pad or change it here.</p><button id="start">Enroll authenticator</button></section>
<section id="verify" hidden><img width="320" alt="Private authenticator enrollment" id="qr"><label>Six-digit code<input id="code" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>
<button id="confirm">Verify and sign out</button></section>
<button id="cancel">Cancel</button></main><script nonce="${nonce}">(${enroll.toString()})(${JSON.stringify(base)})</script></html>`);
  });
  const timeout = setTimeout(() => server.close(), 120000);
  server.once("close", () => clearTimeout(timeout));
  return server.listen(0, "127.0.0.1");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const server = serve(process.argv[2] ?? "");
  server.once("listening", () =>
    console.log(
      "Paste once into an InPrivate address bar within two minutes: http://127.0.0.1:" +
        server.address().port +
        "/",
    ),
  );
}
