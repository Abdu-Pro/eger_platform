"use client";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui";
const messages: Record<string, string> = {
  sent: "If a message is available, check the isolated test inbox. Use the newest link within one minute.",
  confirmed: "Account confirmed. Sign in with the generated test password.",
  invalid:
    "This link is invalid, expired or already used. Request a fresh link.",
  weak: "Choose a different generated password of 16 to 64 printable characters without spaces.",
  failed:
    "Could not verify the request. Check your credentials or request another link.",
  limit: "Too many attempts. Wait one minute and try again.",
  offline: "Service unavailable. Check the account state before retrying.",
  uncertain:
    "Credential updated. Other sessions could not be confirmed as signed out.",
};
export function Controls({
  state,
  active,
}: {
  state: string;
  active: boolean;
}) {
  const [link, setLink] = useState<{ action: string; proof: string } | null>(
    null,
  );
  useEffect(() => {
    if (!location.hash) return;
    const fragment = new URLSearchParams(location.hash.slice(1));
    history.replaceState(history.state, "", location.pathname);
    const action = fragment.has("reset") ? "reset" : "confirm";
    const proof = fragment.get(action);
    queueMicrotask(() =>
      setLink({ action, proof: fragment.size === 1 && proof ? proof : "" }),
    );
  }, []);
  function form(action: string, title: string) {
    const sign = action === "signin";
    const fields = action !== "request" && action !== "confirm";
    return (
      <form method="post" action="/api/account" className="stack">
        <input type="hidden" name="action" value={action} />
        {link && <input type="hidden" name="proof" value={link.proof} />}
        {action === "change" && (
          <label className="field">
            Current test password
            <input
              name="current"
              type="password"
              required
              maxLength={64}
              autoComplete="off"
            />
          </label>
        )}
        {fields && (
          <label className="field">
            {sign ? "Test password" : "New test password"}
            <input
              required
              name="password"
              type="password"
              minLength={16}
              maxLength={64}
              autoComplete="off"
            />
          </label>
        )}
        <button
          className={
            "button " + (action === "request" ? "secondary" : "primary")
          }
        >
          {title}
        </button>
      </form>
    );
  }
  if (link)
    return (
      <Panel
        title={
          link.action === "reset"
            ? "Choose a new password"
            : "Confirm Student C"
        }
      >
        {form(
          link.action,
          link.action === "reset" ? "Reset test password" : "Confirm account",
        )}
      </Panel>
    );
  return (
    <>
      {Object.hasOwn(messages, state) && (
        <p role="status" className="notice">
          {messages[state]}
        </p>
      )}
      {active ? (
        <Panel title="Account security">
          {form("change", "Change test password")}
          <a href="/student">Return to saved applications</a>
        </Panel>
      ) : (
        <div className="plan-grid">
          <Panel title="Sign in">
            {form("signin", "Sign in as Student C")}
            {form("request", "Request recovery link")}
          </Panel>
          <Panel title="Create a test account">
            {form("register", "Create Student C")}
            <p>
              Confirm the message in the local test inbox before signing in.
            </p>
          </Panel>
        </div>
      )}
    </>
  );
}
