import "server-only";
import { cookies, headers } from "next/headers";
import { runtimeMode } from "@/domain/runtime-mode";
import { createClient } from "@supabase/supabase-js";
import { cycle } from "@/domain/catalog";
import { currentPublished, type Published } from "@/domain/published";
import { tasksFor, validTarget, type Application } from "@/domain/planner";

export const origin = "http://127.0.0.1:3314";
export const cookie = "eger-test";
const url = "http://127.0.0.1:54321";

export async function config() {
  const env = process.env;
  const h = await headers();
  if(runtimeMode(env,h.get("host"),h.get("x-forwarded-host")) !== "isolated-ci") return null;
  const key = env.EGER_TEST_PUBLIC_KEY,
    password = env.EGER_TEST_PASSWORD,
    run = env.EGER_TEST_RUN;
  if (
    env.EGER_MODE !== "isolated-ci" ||
    env.GITHUB_ACTIONS !== "true" ||
    env.EGER_TEST_URL !== url ||
    !run ||
    !/^[a-f0-9]{10}$/.test(run) ||
    !key ||
    !password ||
    password.length < 24 ||
    (await headers()).get("host") !== "127.0.0.1:3314"
  )
    return null;
  return {
    key,
    password,
    email: (label: string) =>
      "eger-qa-" + label + "-" + run + "@example.invalid",
  };
}
type Settings = NonNullable<Awaited<ReturnType<typeof config>>>;
export function client(c: Settings, token?: string) {
  return createClient(url, c.key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: token ? { Authorization: "Bearer " + token } : {},
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        }),
    },
  });
}
export async function login(c: Settings, label: string) {
  const { data, error } = await client(c).auth.signInWithPassword({
    email: c.email(label),
    password: c.password,
  });
  if (error || !data.session || data.user?.email !== c.email(label))
    return null;
  return data.session;
}
export async function logout(c: Settings) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return false;
  const response = await fetch(url + "/auth/v1/logout?scope=local", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { apikey: c.key, Authorization: "Bearer " + token },
  });
  return response.ok;
}
export async function session(c: Settings) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token || token.length > 3800) return null;
  const db = client(c, token);
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);
  if (error && (!error.status || error.status >= 500))
    throw Error("Identity service unavailable");
  if (error || !user || user.is_anonymous || !user.email_confirmed_at)
    return null;
  const label = ["a", "b", "c"].find((x) => user.email === c.email(x));
  if (!label) return null;
  return { db, label, id: user.id };
}
type Identity = NonNullable<Awaited<ReturnType<typeof session>>>;
export async function published(db: ReturnType<typeof client>) {
  const {data,error} = await db.from("eger_catalog")
    .select("college,cycle,display_name,source,checked_on,admission_date,admission_source,aid_date,aid_source,version,withdrawn,facts")
    .eq("cycle",cycle).order("college").limit(250);
  if (error || !data || data.length === 250) throw Error("Catalog unavailable");
  return currentPublished(data as Published[],new Date().toISOString().slice(0,10));
}
export async function plans({ db, id }: Identity): Promise<Application[]> {
  const { data, error } = await db
    .from("eger_applications")
    .select("college,admission_target,funding_target,eger_tasks(task,done)")
    .eq("owner_id", id)
    .eq("cycle", cycle)
    .order("college");
  if (error) throw Error("Planner unavailable");
  return data.map((row) => ({
    id: row.college,
    cycle,
    targets: {
      admission: row.admission_target ?? "",
      funding: row.funding_target ?? "",
    },
    completed: row.eger_tasks.filter((t) => t.done).map((t) => t.task),
  }));
}
export async function mutate({ db, id }: Identity, form: URLSearchParams) {
  const college = form.get("college"),
    action = form.get("action"),
    track = form.get("track"),
    task = form.get("task"),
    date = form.get("date");
  const item = (await published(db)).find((i) => i.id === college);
  if (!item) return false;
  const row = { college: item.id, cycle, owner_id: id };
  const apps = db.from("eger_applications");
  if (action === "save" && form.size === 2 && !item.publication?.stale && !item.publication?.withdrawn) {
    const r = await apps.insert(row).select("college").single();
    return !r.error;
  }
  if (track !== "admission" && track !== "funding") return false;
  if (
    action === "date" &&
    form.size === 4 &&
    date !== null &&
    validTarget(date)
  ) {
    const r = await apps
      .update({ [track + "_target"]: date || null })
      .match(row)
      .select("college")
      .single();
    return !r.error;
  }
  if (
    (action === "complete" || action === "reopen") &&
    form.size === 4 &&
    tasksFor(item, track).some((t) => t.key === task)
  ) {
    const key = { ...row, track, task };
    const table = db.from("eger_tasks");
    if (action === "reopen") {
      const r = await table.delete().match(key);
      return !r.error;
    }
    // Existing incomplete rows and simultaneous clicks are valid states.
    const completeExisting = () => table.update({ done: true }).match(key).select("task");
    const existing = await completeExisting();
    if (existing.error) return false;
    if (existing.data.length === 1) return true;
    const inserted = await table.insert({ ...key, done: true });
    if (!inserted.error) return true;
    if (inserted.error.code !== "23505") return false;
    const retry = await completeExisting();
    return !retry.error && retry.data.length === 1;
  }
  return false;
}
