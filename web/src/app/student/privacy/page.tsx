import { guardPage } from "@/server/owner-access";
import { redirect } from "next/navigation";
import { Head, Panel } from "@/components/ui";
import { config, session } from "@/server/student";
import { exportData } from "@/server/privacy";
import "@/features/student/planner.css";

export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  await guardPage("/student/privacy");
  const c = await config();
  if (!c) return <Head label="Privacy preview" title="Private controls unavailable" copy="No private connection is configured." />;
  const who = await session(c).catch(() => undefined);
  if (who === null) redirect("/sign-in?state=expired");
  if (!who) return <Head label="Privacy" title="Identity unavailable" copy="Try again without sharing personal information." />;
  const data = await exportData(who).catch(() => undefined);
  if (!data) return <Head label="Privacy" title="Data unavailable" copy="Try again before removing any records." />;
  const { state } = await searchParams;
  return (
    <div className="planner">
      <Head label="Isolated student workspace" title="Privacy & data" copy="Fictional records only. Control your saved applications across all cycles.">
        <a className="button secondary" href="/student">Back to saved applications</a>
      </Head>
      {state === "removed" && <p role="status" className="notice">Application removal processed. Your other records are unchanged.</p>}
      {state === "failed" && <p role="alert" className="notice">Could not confirm the request. Check your data and try again.</p>}
      {state === "limit" && <p role="alert" className="notice">Too many attempts. Wait one minute.</p>}
      <div className="plan-grid">
        <Panel title="Download your saved data">
          <p>Export all saved college cycles, personal dates, exam plans and checklist progress as a JSON file. No credentials or other students&apos; records.</p>
          <form method="post" action="/api/privacy">
            <button className="button primary" name="action" value="export">Download my data</button>
          </form>
        </Panel>
        <Panel title="Remove saved applications">
          <p>Remove an application and its checklist. This does not change the college catalog.</p>
          {!data.applications.length && <p>No applications to remove.</p>}
          {data.applications.map((row) => (
            <details key={row.college + ":" + row.cycle} className="stack">
              <summary>{row.college} · {row.cycle}</summary>
              <form className="stack" method="post" action="/api/privacy">
                <input type="hidden" name="college" value={row.college} />
                <input type="hidden" name="cycle" value={row.cycle} />
                <label><input type="checkbox" name="confirm" value="remove" required /> I understand this removes the saved dates and checklist.</label>
                <button className="button secondary" name="action" value="remove">Remove {row.college} {row.cycle}</button>
              </form>
            </details>
          ))}
        </Panel>
      </div>
      <Panel title="Delete test account">
        {who.label !== "c" ? (
          <p>Available only to the independently registered test account. The two shared fixtures are not deletable here.</p>
        ) : (
          <details className="stack">
            <summary>Review account deletion</summary>
            <p>This permanently deletes this fictional account and all its saved plans, including other cycles. Export first if you want a copy. This isolated test has no production backups.</p>
            <form className="stack" method="post" action="/api/privacy">
              <label className="field">Current test password <input name="password" type="password" minLength={16} maxLength={64} required autoComplete="off" /></label>
              <label className="field">Type DELETE TEST ACCOUNT <input name="confirm" required maxLength={19} autoComplete="off" /></label>
              <button className="button secondary" name="action" value="delete">Delete test account permanently</button>
            </form>
          </details>
        )}
      </Panel>
    </div>
  );
}
