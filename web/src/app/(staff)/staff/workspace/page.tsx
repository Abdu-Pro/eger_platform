import { guardPage } from "@/server/owner-access";
import {EditorialGate,type Gate} from "@/features/staff/editorial-gate";
import { readiness } from "@/domain/readiness";
import type { PilotDraft } from "@/server/staff";
import { evidenceFields,isClock,zones } from "@/domain/evidence";
import { Head, Panel } from "@/components/ui";
import { config, published } from "@/server/student";
import { queue, roles, staffIdentity, pilotQueue, type PilotClaim } from "@/server/staff";
export const dynamic = "force-dynamic";
const api = "/api/staff";
function pilotLabel(claim: PilotClaim) {
  switch (claim.kind) {
    case "calendar": return claim.date + " (date only; closing time unknown)";
    case "applicant_local": return claim.date + " " + claim.time + " applicant local time";
    case "relative_offer": return "Within " + claim.days + " days of admission offer";
    case "conflict": return ["admission","aid"].includes(claim.key) ? "Conflicting source instructions — no fixed deadline" : "Conflicting evidence — verification needed";
    case "override": return "Superseding date " + claim.date + " (previously " + claim.prior_date + "); closing time unknown";
    case "historical_cost": return "Historical " + claim.year + " — USD " + claim.amount;
    case "current_cost": return "Current intake " + claim.year + " — USD " + claim.amount;
    case "unknown": return "Unknown / verification needed";
    default: return "Source note";
  }
}
function ReviewSummary({ draft }: { draft: PilotDraft }) {
  const s = readiness(draft, new Date().toISOString().slice(0, 10));
  const labels = (keys: string[]) => keys.join(", ").replaceAll("_", " ");
  return <div className="notice">
    <strong>Review status · {s.next}</strong>
    <p>Oldest check {s.oldest ?? "unknown"} · {s.fresh ? "Recheck by " + s.recheck + " UTC" : "Check sources again"}</p>
    {s.holds.length > 0 && <p>Blockers · {labels(s.holds)}</p>}
    {s.unknown.length > 0 && <p>Unknown · {labels(s.unknown)}</p>}
    {s.historical.length > 0 && <p>Prior-year costs only · {labels(s.historical)}</p>}
    {s.timing.map(t => <p key={t}>{t}</p>)}
  </div>;
}
async function PilotPanel({who}: {who: NonNullable<Awaited<ReturnType<typeof staffIdentity>>>}) {
  const drafts=await pilotQueue(who).catch(()=>null);
  const gates=new Map<string,Gate>();
  await Promise.all((drafts??[]).filter(d=>d.latest).map(async d=>{
    const {data,error}=await who.db.rpc("eger_staff_editorial",{item:d.id,operation:"inspect",expected:null,decisions:{},note:null});
    if(!error&&data?.item===d.id&&Array.isArray(data.allowed)) gates.set(d.id,data);
  }));
  return <Panel title="Private pilot source drafts">
    <p className="notice">Private workspace. Review controls require a current permit. Synthetic rehearsals are separate. No public delivery. Latest three accessible revisions per college and round; older history stays private. Source URLs are plain text and never fetched by the application.</p>
    {!drafts && <p role="alert">Pilot queue unavailable. Existing editorial work remains available.</p>}
    {drafts?.map(d => <article key={d.id} className="panel stack">
      <h3>{d.display_name}</h3>
      <p>{d.college} | {d.cycle} | {d.round} | Draft revision {d.revision} | {d.latest?"Latest draft":"Superseded draft"} | {d.state === "rehearsed" ? "Private rehearsal recorded" : d.state === "approve" ? "Reviewed privately; not public" : d.state === "return" ? "Returned for correction" : "Not reviewed"}</p>
      <ReviewSummary draft={d} />
      {!d.fresh && <p role="status" className="notice">Evidence needs a fresh source check; do not advance this revision.</p>}
      {d.review_note && <p>Review note: {d.review_note} ({d.reviewed_at?.slice(0,10)})</p>}
      {d.rehearsal_note && <p>Private rehearsal: {d.rehearsal_note} ({d.rehearsed_at?.slice(0,10)})</p>}
      {d.claims.map(c => <details key={c.key}>
        <summary>{c.key.replaceAll("_", " ")}: {pilotLabel(c)}</summary>
        <p>{c.detail}</p>
        <p>Checked {c.checked_on}</p>
        {c.sources.map((source,i)=><p key={i} style={{overflowWrap:"anywhere"}}>{c.kind==="override"?(i===0?"Previous source: ":"Superseding source: "):""}{source}{c.positions?.[i] ? " - "+c.positions[i] : ""}</p>)}
        {d.claim_checks?.[c.key] && <p>Review: {d.claim_checks[c.key].verdict === "unresolved" ? "Unresolved" : "Supported as stated; limitations retained"}</p>}
        {d.dispositions?.[c.key] && <p>Private rehearsal: {d.dispositions[c.key].disposition === "withheld" ? "Withheld" : "Candidate only"} - {d.dispositions[c.key].reason}</p>}
      </details>)}
      {gates.has(d.id) && who.role && <EditorialGate draft={d} gate={gates.get(d.id)!} role={who.role}/>}
      {!gates.has(d.id) && d.can_review && <>
        {d.fresh && <form method="post" action={api} className="stack">
          <input type="hidden" name="item" value={d.id} />
          <fieldset className="stack">
            <legend>Review every exact claim and retain its limits</legend>
            {d.claims.map(c => <label key={c.key}><input type="checkbox" name={"claim_"+c.key} value={c.kind} required /> {c.key.replaceAll("_"," ")}: {c.kind === "unknown" || c.kind === "conflict" ? "Retain as unresolved" : "Source supports this claim as stated"}</label>)}
            <label><input type="checkbox" name="cycle_ok" value="yes" required /> Intake and application round checked</label>
          </fieldset>
          <label>Independent review reason <textarea name="note" required minLength={3} maxLength={500}/></label>
          <button className="button primary" name="action" value="pilot_approve">Approve synthetic draft privately</button>
        </form>}
        <form method="post" action={api} className="stack">
          <input type="hidden" name="item" value={d.id}/>
          <label>Correction requested <textarea name="note" required minLength={3} maxLength={500}/></label>
          <button className="button secondary" name="action" value="pilot_return">Return synthetic draft for correction</button>
        </form>
      </>}
      {!gates.has(d.id) && d.can_rehearse && <form method="post" action={api} className="stack">
        <input type="hidden" name="item" value={d.id}/>
        <label><input type="checkbox" name="confirmation" value="PRIVATE QA ONLY" required /> I understand this creates only a private synthetic rehearsal receipt, not a publication.</label>
        <label>Rehearsal reason <textarea name="note" required minLength={3} maxLength={500}/></label>
        <button className="button primary" name="action" value="pilot_rehearse">Rehearse private promotion</button>
      </form>}
    </article>)}
  </Panel>;
}

function Exit() {
  return (
    <form method="post" action={api}>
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
  await guardPage("/staff/workspace");
  const c = await config();
  if (!c)
    return (
      <Head
        label="Staff access"
        title="Staff desk unavailable"
        copy="No editorial connection is configured."
      />
    );
  const who = await staffIdentity(c).catch(() => null);
  const { state } = await searchParams;
  return (
    <>
      <Head
        label="Isolated editorial workspace"
        title={who?.role ? "Editorial queue" : "Staff access"}
        copy="Fictional records only. Independent approval and two-factor verification."
      >
        {who && <Exit />}
      </Head>
      {state === "out" && (
        <p role="status" className="notice">Signed out.</p>
      )}
      {state === "unconfirmed" && (
        <p role="alert" className="notice">
          Signed out here. Provider sign-out could not be confirmed.
        </p>
      )}
      {state === "failed" && (
        <p role="alert" className="notice">
          Request denied. Check your access and try again.
        </p>
      )}
      {state === "stale" && <p role="alert" className="notice">This revision or decision has changed. Reload the latest draft before acting.</p>}
      {state === "saved" && (
        <p role="status" className="notice">
          Editorial action saved.
        </p>
      )}
      {!who ? (
        <Panel title="Choose a synthetic staff account">
          <form method="post" action={api}>
            <input type="hidden" name="action" value="login" />
            {roles.map((r) => (
              <button
                key={r}
                className="button secondary"
                name="fixture"
                value={r}
              >
                Test {r}
              </button>
            ))}
          </form>
        </Panel>
      ) : !who.role ? (
        <Panel title="Second-factor verification required">
          <p>
            Access is restricted until a current authenticator code and assigned
            staff role are verified.
          </p>
          <form method="post" action={api} className="stack">
            <label>
              Authenticator code{" "}
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
              />
            </label>
            <button className="button primary" name="action" value="verify">
              Verify access
            </button>
          </form>
        </Panel>
      ) : (
        <>
          <p className="notice">
            Verified {who.role} access Â· MFA required on every action
          </p>
          {who.role === "editor" && (
            <Panel title="Submit fictional college evidence">
              <form method="post" action={api} className="stack">
                <p>For a correction or withdrawal, choose the current revision below; a withdrawn record cannot be republished in this slice.</p>
                <label>Operation <select name="operation"><option value="new">New record</option><option value="correct">Correct published record</option><option value="withdraw">Withdraw published record</option></select></label>
                <label>Base revision <input name="base_version" type="number" min="0" max="999999999" defaultValue="0" required /></label>
                <label>
                  College identifier{" "}
                  <input
                    name="college"
                    required
                    pattern="qa-[a-z0-9-]{2,50}"
                    maxLength={53}
                  />
                </label>
                <label>
                  Display name <input name="name" required maxLength={100} />
                </label>
                <label>
                  Evidence source{" "}
                  <input name="source" required type="url" maxLength={200} />
                </label>
                <label>
                  Evidence note{" "}
                  <textarea name="evidence" required maxLength={500} />
                </label>
                <label>
                  Checked on (UTC) <input name="date" type="date" required />
                </label>
                <p>For withdrawal keep the existing display name and leave all deadline fields blank. Explain the reason in the evidence note.</p>
                <p>Optional calendar dates. Supply a separate fictional source for each known date; leave both fields blank if unknown. No closing hour is inferred.</p>
                <label>Admission deadline <input name="admission" type="date" /></label>
                <label>Admission deadline source <input name="admission_url" type="url" maxLength={200} /></label>
                <label>Aid deadline <input name="aid" type="date" /></label>
                <label>Aid deadline source <input name="aid_url" type="url" maxLength={200} /></label>
                <details><summary>Comprehensive fact evidence (optional)</summary>
                  <p>Enter all known facts for this revision; blanks mean unknown, not no aid. A correction replaces the full fact set. Every supplied fact requires its own fictional source and checked date. US annual costs are USD.</p>
                  {evidenceFields.map(([key,label,options])=><fieldset key={key} className="stack">
                    <legend>{label}</legend>
                    <label>Value {options.length ? <select name={"fact_"+key+"_value"}><option value="">Unknown</option>{options.map(v=><option key={v} value={v}>{v}</option>)}</select> : <input name={"fact_"+key+"_value"} type={isClock(key) ? "time" : "number"} min={isClock(key)?undefined:0} max={isClock(key)?undefined:9999999.99} step={isClock(key)?undefined:".01"}/>}</label>
                    {isClock(key)&&<label>Time zone <select name={"fact_"+key+"_zone"}><option value="">Unknown</option>{zones.map(z=><option key={z}>{z}</option>)}</select></label>}
                    <label>Fact source <input type="url" maxLength={200} name={"fact_"+key+"_source"}/></label>
                    <label>Fact checked on <input type="date" name={"fact_"+key+"_date"}/></label>
                  </fieldset>)}
                </details>
                <input type="hidden" name="cycle" value="Fall 2027" />
                <button className="button primary" name="action" value="submit">
                  Submit for review
                </button>
              </form>
            </Panel>
          )}
          <Panel title="Current published revisions">
            {(await published(who.db)).map(item=><p key={item.id}>{item.name} ({item.id}) Â· Revision {item.publication?.version} Â· {item.publication?.withdrawn ? "Withdrawn" : "Published"}</p>)}
          </Panel>
          <PilotPanel who={who} />
          <Panel title="Independent review">
            {(await queue(who)).map((d) => (
              <article key={d.id} className="panel stack">
                <h3>{d.display_name}</h3>
                <p>
                  {d.cycle} Â· {d.state} Â· {d.operation} Â· Base revision {d.base_version}
                </p>
                <p>
                  {d.source} Â· {d.checked_on}
                </p>
                <p>{d.evidence}</p>
                {evidenceFields.map(([key,label])=>d.facts[key]&&<p key={key}>{label}: {d.facts[key]?.value} {d.facts[key]?.zone} Â· {d.facts[key]?.source} Â· Checked {d.facts[key]?.checked_on}</p>)}
                <p>Admission date: {d.admission_date ?? "Unknown"} {d.admission_source}</p>
                <p>Aid date: {d.aid_date ?? "Unknown"} {d.aid_source}</p>
                {d.state === "return" && d.return_reason && <p>Correction requested: {d.return_reason}</p>}
                {((who.role === "reviewer" && d.state === "pending") ||
                  (who.role === "publisher" && d.state === "approve")) && (
                  <form method="post" action={api} className="stack">
                    <input type="hidden" name="item" value={d.id} />
                    <label>
                      All supplied facts, sources and dates checked{" "}
                      <select name="source_ok">
                        <option value="no">Not yet</option>
                        <option value="yes">Yes</option>
                      </select>
                    </label>
                    <label>
                      Cycle checked{" "}
                      <select name="cycle_ok">
                        <option value="no">Not yet</option>
                        <option value="yes">Yes</option>
                      </select>
                    </label>
                    <label>
                      Review note <textarea name="note" maxLength={500} />
                    </label>
                    {who.role === "reviewer" ? (
                      <>
                        <button
                          className="button primary"
                          name="action"
                          value="approve"
                        >
                          Approve evidence
                        </button>
                        <button
                          className="button secondary"
                          name="action"
                          value="return"
                        >
                          Return for correction
                        </button>
                      </>
                    ) : (
                      <button
                        className="button primary"
                        name="action"
                        value="publish"
                      >
                        Publish reviewed record
                      </button>
                    )}
                  </form>
                )}
              </article>
            ))}
          </Panel>
        </>
      )}
    </>
  );
}
