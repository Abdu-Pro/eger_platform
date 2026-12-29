import { guardPage } from "@/server/owner-access";
import { Select, Tray } from "@/features/public/catalog";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Head, Panel, Fact } from "@/components/ui";
import { config, session, plans, published } from "@/server/student";
import { cycle } from "@/domain/catalog";
import { summary, tasksFor, targetNote } from "@/domain/planner";
import "@/features/student/planner.css";
export const dynamic = "force-dynamic";
function Exit() {
  return (
    <form method="post" action="/api/session">
      <button className="button secondary" name="action" value="logout">
        Sign out
      </button>
    </form>
  );
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  await guardPage("/student");
  const c = await config();
  if (!c)
    return (
      <Head
        label="Student access"
        title="Test desk unavailable"
        copy="No private connection is configured."
      />
    );
  const who = await session(c).catch(() => undefined);
  if (who === null) redirect("/sign-in?state=expired");
  const data =
    who &&
    (await Promise.all([plans(who), published(who.db)]).catch(() => undefined));
  if (!who || !data)
    return (
      <Panel title="Could not load saved plans">
        <p role="alert">
          Check the test service and reload. No preview data is shown.
        </p>
        <Exit />
      </Panel>
    );
  const [saved, colleges] = data;
  const { state } = await searchParams;
  const available = colleges.filter(
    (i) =>
      !i.publication?.stale &&
      !i.publication?.withdrawn &&
      !saved.some((p) => p.id === i.id),
  );
  return (
    <div className="planner">
      <Head
        label={"Student " + who.label.toUpperCase() + " · Test account"}
        title="Saved applications"
        copy={
          cycle +
          " · Fictional choices saved for this test run. No submissions."
        }
      >
        <Exit />
      </Head>
      <a className="button primary" href="/student/tests">
        My exam plans
      </a>{" "}
      <a className="button secondary" href="/student/privacy">
        Privacy &amp; data
      </a>
      {who.label === "c" && (
        <a className="button secondary" href="/account">
          Account security
        </a>
      )}
      {state && (
        <p className="notice" role="status">
          {state === "saved"
            ? "Changes saved."
            : "Save failed. Check the plan below and try again."}
        </p>
      )}
      <h2>My Colleges</h2>
      <Link href="/colleges" className="button secondary">
        Explore colleges
      </Link>
      <Tray items={colleges.filter((i) => !i.publication?.withdrawn)} />
      {saved.map((plan) => {
        const item = colleges.find((i) => i.id === plan.id);
        if (!item) return null;
        return (
          <article key={item.id} className="short-row">
            <div>
              <strong>
                {item.name} · {summary(item, plan).status}
              </strong>
              {item.publication?.withdrawn || item.publication?.stale ? (
                <p>Recheck dates with the college</p>
              ) : (
                <>
                  <div>Admission · {item.facts[2].text}</div>
                  <div>Aid · {item.facts[3].text}</div>
                </>
              )}
            </div>
            <Select item={item} />
            <a className="button secondary" href={"#checklist-" + item.id}>
              Open checklist
            </a>
          </article>
        );
      })}
      {!saved.length && (
        <p className="notice">
          No applications yet. Save a college to start your checklist.
        </p>
      )}
      {saved.map((plan) => {
        const item = colleges.find((i) => i.id === plan.id);
        if (!item)
          return (
            <Panel key={plan.id} title={plan.id}>
              <p>
                Published details unavailable. Your saved records remain in
                Privacy &amp; data.
              </p>
            </Panel>
          );
        const progress = summary(item, plan);
        return (
          <section key={item.id} id={"checklist-" + item.id} tabIndex={-1}>
            <div className="plan-summary">
              <h2>{item.name}</h2>
              <strong>
                {progress.count} of {progress.total} tasks · {progress.status}
              </strong>
            </div>
            {item.publication?.withdrawn && (
              <p className="notice" role="status">
                College information withdrawn. Your private tasks and targets
                remain available; verify requirements independently.
              </p>
            )}
            <progress
              aria-label={item.name + " progress"}
              max={progress.total}
              value={progress.count}
            />
            <div className="plan-grid">
              {(["admission", "funding"] as const).map((track) => {
                const title = track === "admission" ? "Admission" : "Funding";
                const due = item.facts[track === "admission" ? 2 : 3];
                const fields = (
                  <>
                    <input type="hidden" name="college" value={item.id} />
                    <input type="hidden" name="track" value={track} />
                  </>
                );
                return (
                  <Panel key={track} title={title + " checklist"}>
                    <p>Published fictional deadline</p>
                    <Fact value={due} />
                    <form className="stack" action="/api/session" method="post">
                      {fields}
                      <label className="field">
                        {title} target
                        <input
                          type="date"
                          name="date"
                          defaultValue={plan.targets[track]}
                        />
                      </label>
                      <p>{targetNote(plan.targets[track], due)}</p>
                      <button
                        className="button secondary"
                        name="action"
                        value="date"
                      >
                        Save {track} date
                      </button>
                    </form>
                    {tasksFor(item, track).map((t) => {
                      const done = plan.completed.includes(t.key);
                      return (
                        <form
                          className="short-row"
                          key={t.key}
                          method="post"
                          action="/api/session"
                        >
                          {fields}
                          <input type="hidden" name="task" value={t.key} />
                          <span>
                            {t.label}
                            <small className="meta">
                              <br />
                              {t.hint}
                            </small>
                          </span>
                          <button
                            className={
                              "button " + (done ? "secondary" : "primary")
                            }
                            name="action"
                            value={done ? "reopen" : "complete"}
                            aria-label={
                              (done ? "Reopen " : "Complete ") + t.label
                            }
                          >
                            {done ? "Reopen" : "Complete"}
                          </button>
                        </form>
                      );
                    })}
                  </Panel>
                );
              })}
            </div>
          </section>
        );
      })}
      {!!available.length && (
        <Panel title="Add a college">
          {available.map((i) => (
            <form
              key={i.id}
              className="short-row"
              method="post"
              action="/api/session"
            >
              <input type="hidden" name="action" value="save" />
              <strong>{i.name}</strong>
              <button className="button primary" name="college" value={i.id}>
                Save {i.name}
              </button>
            </form>
          ))}
        </Panel>
      )}
    </div>
  );
}
