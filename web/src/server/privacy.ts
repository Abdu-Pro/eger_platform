import "server-only";
import { client, config, session } from "@/server/student";

type Settings = NonNullable<Awaited<ReturnType<typeof config>>>;
type Identity = NonNullable<Awaited<ReturnType<typeof session>>>;
type ExportRecord = {
  college: string;
  cycle: string;
  admission_target: string | null;
  funding_target: string | null;
  tasks: { track: string; task: string; done: boolean }[];
};
export type StudentExport = { schema_version: 1; exam_plans: import("@/domain/exams").ExamPlan[]; applications: ExportRecord[] };

export async function exportData(who: Identity): Promise<StudentExport> {
  const { data, error } = await who.db.rpc("eger_student_export");
  if (error || data?.schema_version !== 1 || !Array.isArray(data.exam_plans) || !Array.isArray(data.applications))
    throw Error("Export unavailable");
  return data;
}

export async function removeApplication(who: Identity, college: string, cycle: string) {
  // Personal data only, including older cycles. No catalog deletion.
  if (!/^[a-z][a-z0-9-]{1,55}$/.test(college) || !/^Fall 20[0-9]{2}$/.test(cycle))
    return false;
  const { error } = await who.db.from("eger_applications").delete()
    .eq("owner_id", who.id).eq("college", college).eq("cycle", cycle);
  return !error; // Repeated removal is safe and does not reveal another owner.
}

export async function deleteTestAccount(c: Settings, who: Identity, password: string) {
  if (who.label !== "c" || !/^[\x21-\x7e]{16,64}$/.test(password)) return false;
  const auth = client(c).auth;
  const { data, error } = await auth.signInWithPassword({
    email: c.email("c"), password,
  });
  if (error || !data.session || data.user?.id !== who.id || !data.user.email_confirmed_at)
    return false;
  try {
    // Provider-issued, fresh password session only, never sent to the browser.
    const db = client(c, data.session.access_token);
    const result = await db.rpc("eger_delete_synthetic_student", {
      confirmation: "DELETE TEST ACCOUNT",
    });
    return !result.error && result.data === true;
  } finally {
    // On failure, revoke the temporary session. On success the user/session
    // should already be deleted. This cleanup does not determine success.
    await auth.signOut({ scope: "local" }).catch(() => null);
  }
}
