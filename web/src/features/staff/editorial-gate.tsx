import type { ReactNode } from "react";
import type { PilotDraft } from "@/server/staff";

export type Gate = {
  allowed: string[];
  item: string;
  fingerprint: string;
  phase:
    | "pending"
    | "confirmed"
    | "reviewed"
    | "returned"
    | "authorized"
    | "withdrawn";
  checks: Record<string, string>;
  projection: Record<string, string | number>;
};
type Claim = PilotDraft["claims"][number];

const text = (key: string) => key.replaceAll("_", " ");
const canVerify = (c: Claim) =>
  c.kind === "current_cost" || c.kind === "calendar";
const status: Record<Gate["phase"], string> = {
  pending: "Awaiting editor confirmation",
  confirmed: "Awaiting independent review",
  reviewed: "Awaiting publisher authorization",
  returned: "Returned. Correct this through a fresh draft",
  authorized: "Authorized privately. Not publicly released",
  withdrawn: "Withdrawn. Any correction needs a fresh draft",
};
function value(c: Claim) {
  switch (c.kind) {
    case "calendar":
      return c.date + " (date only, closing time unknown)";
    case "applicant_local":
      return c.date + " " + c.time + " applicant local time";
    case "relative_offer":
      return "Within " + c.days + " days of admission offer";
    case "conflict":
      return "Conflicting evidence; unresolved";
    case "override":
      return (
        "Superseding date " +
        c.date +
        " (previously " +
        c.prior_date +
        "); closing time unknown"
      );
    case "historical_cost":
      return "Historical " + c.year + ": USD " + c.amount;
    case "current_cost":
      return "Current intake " + c.year + ": USD " + c.amount;
    case "unknown":
      return "Unknown; verification needed";
    default:
      return "Source note";
  }
}
const summary = (c: Claim) =>
  `${text(c.key)} | ${c.kind} | ${value(c)} | Checked ${c.checked_on}`;

function Action({
  gate,
  action,
  label,
  secondary,
  children,
}: {
  gate: Gate;
  action: string;
  label: string;
  secondary?: boolean;
  children?: ReactNode;
}) {
  return (
    <form method="post" action="/api/staff" className="stack">
      <input type="hidden" name="item" value={gate.item} />
      <input type="hidden" name="fingerprint" value={gate.fingerprint} />
      {children}
      <label>
        {label} note{" "}
        <textarea name="note" required minLength={3} maxLength={300} />
      </label>
      <button
        className={"button " + (secondary ? "secondary" : "primary")}
        name="action"
        value={"editorial_" + action}
      >
        {label}
      </button>
    </form>
  );
}

export function EditorialGate({
  draft,
  gate,
  role,
}: {
  draft: PilotDraft;
  gate: Gate;
  role: string;
}) {
  if (!draft.latest || gate.item !== draft.id) return null;
  const { phase } = gate;
  const headingId = "gate-" + draft.id;
  return (
    <section className="stack" aria-labelledby={headingId}>
      <h4 id={headingId}>
        Private editorial gate · {draft.display_name}, revision {draft.revision}
      </h4>
      <p role="status">{status[phase]}</p>
      <p className="notice">
        No action here publishes to the public. Correct errors with a fresh
        draft. Withhold any dependent or conditional fact that cannot stand
        alone with its conditions.
      </p>
      {!draft.fresh && (
        <p className="notice">
          Evidence needs a fresh source check, so this revision cannot advance.
        </p>
      )}

      {role === "editor" && phase === "pending" && draft.fresh && (
        <Action gate={gate} action="confirm" label="Confirm draft" />
      )}

      {role === "reviewer" && phase === "confirmed" && (
        <>
          {draft.fresh && (
            <Action gate={gate} action="review" label="Record review">
              <fieldset className="stack">
                <legend>
                  Decide every claim using the sources and details above
                </legend>
                <p>
                  Only individually permitted current costs and future calendar
                  dates can be verified. Check the cycle and return the draft if
                  nothing can be verified. Withhold either one if it depends on
                  a condition or another fact.
                </p>
                {draft.claims.map((c) => (
                  <label key={c.key}>
                    {summary(c)}{" "}
                    <select name={"field_" + c.key} required defaultValue="">
                      <option value="">Choose a decision</option>
                      <option value="withhold">Withhold</option>
                      {gate.allowed.includes(c.key) && canVerify(c) && (
                        <option value="verify">Verify</option>
                      )}
                    </select>
                  </label>
                ))}
              </fieldset>
            </Action>
          )}
          <Action
            gate={gate}
            action="return"
            label="Return for correction"
            secondary
          />
        </>
      )}

      {role === "publisher" &&
        (phase === "reviewed" || phase === "authorized") && (
          <div>
            <h5>Reviewer decisions</h5>
            <ul>
              {draft.claims.map((c) => (
                <li key={c.key}>
                  {summary(c)}:{" "}
                  <strong>{gate.checks[c.key] ?? "not recorded"}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}

      {phase === "authorized" && (
        <div>
          <h5>Private fields · dates only or annual USD</h5>
          {Object.keys(gate.projection).length === 0 ? (
            <p>No facts included.</p>
          ) : (
            <dl style={{ overflowWrap: "anywhere" }}>
              {Object.entries(gate.projection).map(([key, item]) => (
                <div key={key}>
                  <dt>{text(key)}</dt>
                  <dd>{item}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {role === "publisher" && phase === "reviewed" && draft.fresh && (
        <Action gate={gate} action="authorize" label="Authorize privately" />
      )}
      {role === "publisher" && phase === "authorized" && (
        <Action
          gate={gate}
          action="withdraw"
          label="Withdraw authorization"
          secondary
        />
      )}
    </section>
  );
}
