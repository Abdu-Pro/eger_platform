// Explicit mode selection; never infer a deploy is safe from an untrusted Host header.
export type RuntimeMode = "local-preview" | "isolated-ci" | "closed";
export function runtimeMode(env: Readonly<Record<string,string|undefined>>, host: string|null, forwardedHost: string|null = null): RuntimeMode {
  // A provider marker or staging configuration always closes these local-only modes.
  if (["NETLIFY","VERCEL","CF_PAGES","AWS_LAMBDA_FUNCTION_NAME","CONTEXT","DEPLOY_ID","URL","DEPLOY_URL"].some(k=>env[k]) || Object.keys(env).some(k=>k.startsWith("STAGE_"))) return "closed";
  if (forwardedHost && forwardedHost !== host) return "closed";
  if (env.EGER_MODE === "isolated-ci" && env.GITHUB_ACTIONS === "true" && host === "127.0.0.1:3314") return "isolated-ci";
  if (env.EGER_MODE === "local-preview" && /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host??"")) return "local-preview";
  return "closed";
}
