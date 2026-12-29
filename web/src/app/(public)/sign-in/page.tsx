import { guardPage } from "@/server/owner-access";
import "@/features/student/planner.css";
import { Head, Panel, Preview } from "@/components/ui";
import { config, session } from "@/server/student";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  await guardPage("/sign-in");
  const c = await config();
  if (!c)
    return (
      <Preview
        title="Account preview"
        copy="Sign-in is unavailable. No email is collected. Explore the temporary plan without an account."
      />
    );
  const { state } = await searchParams;
  const who = await session(c).catch(() => undefined);
  return (
    <>
      <Head
        label="Student access · isolated test"
        title="Sign in to your plan"
        copy="Choose a fictional student. Each plan is saved only for this test run. Never enter personal information."
      />
      {state && (
        <p className="notice" role="status">
          {state === "out"
            ? "Signed out."
            : state === "unconfirmed"
              ? "Cookie cleared. Server logout could not be confirmed."
              : state === "expired"
                ? "Sign in again to continue."
                : state === "deleted"
                  ? "Test account deleted. Its saved applications and tasks have been removed."
                : "Sign-in unavailable. Please try again."}
        </p>
      )}
      <Panel title="Test accounts">
        {who === undefined ? (
          <p role="alert">Identity check unavailable. Reload to retry.</p>
        ) : who ? (
          <a className="button primary" href="/student">
            Open saved plans
          </a>
        ) : (
          <div className="plan-actions">
            {["a", "b"].map((label) => (
              <form key={label} method="post" action="/api/session">
                <input type="hidden" name="action" value="login" />
                <button
                  className={
                    "button " + (label === "a" ? "primary" : "secondary")
                  }
                  name="student"
                  value={label}
                >
                  Sign in as Student {label.toUpperCase()}
                </button>
              </form>
            ))}
          </div>
        )}
        <p>
          Discover and My plan are separate previews. They do not access these
          accounts.
        </p>
      </Panel>
      {!who && (
        <a className="button secondary" href="/account">
          Account setup and recovery
        </a>
      )}
    </>
  );
}
