// Reused provider validation for owner-stage only, not student or staff authorization.
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const jwt = /^[\w-]+\.[\w-]+\.[\w-]+$/;
export function provider(env, send) {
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
// This is intentionally a verifier only. It returns no token, key, factor or email.
// The caller must derive CONTEXT from the verified hosting runtime, never a header.
export async function verifyHostedOwner(request, env, send) {
  try {
    const url=new URL(request.url);
    if(env.STAGE_MODE!=="owner-rehearsal" || env.CONTEXT!=="production" || !/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.netlify\.app$/.test(env.STAGE_ORIGIN??"") || url.origin!==env.STAGE_ORIGIN || request.headers.get("host")!==url.host) return {ok:false};
    const name="__Host-eger-stage=";
    const tokens=(request.headers.get("cookie")??"").split(";").map(c=>c.trim()).filter(c=>c.startsWith(name));
    if(tokens.length!==1) return {ok:false};
    const token=tokens[0].slice(name.length);
    await provider(env,send).validate(token);
    return {ok:true,userId:env.STAGE_UID};
  }catch{return {ok:false};}
}