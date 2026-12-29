import { guardPage } from "@/server/owner-access";
import { Head, Panel } from "@/components/ui";
import { config, session } from "@/server/student";
import { Controls } from "./controls";
import "@/features/student/planner.css";
export const dynamic = "force-dynamic";
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  await guardPage("/account");
  const c = await config();
  if (!c)
    return (
      <Head
        label="Account preview"
        title="Test accounts unavailable"
        copy="This preview collects no credentials."
      />
    );
  const who = await session(c).catch(() => undefined);
  if (who === undefined || (who && who.label !== "c"))
    return (
      <Head
        label="Test account"
        title="Account unavailable"
        copy="Check the service or sign out of the other student desk first."
      />
    );
  const { state } = await searchParams;
  return (
    <div className="planner">
      <Head
        label="Isolated account · Student C"
        title="Account access"
        copy="Use generated test credentials only. Never enter a personal password. Messages stay in the local test inbox."
      />
      {state === "updated" ? (
        <Panel title="Password updated">
          <p role="status">Sign in again to open your saved applications.</p>
          <a className="button primary" href="/account">
            Continue to sign in
          </a>
        </Panel>
      ) : (
        <Controls
          state={typeof state === "string" ? state : ""}
          active={!!who}
        />
      )}
    </div>
  );
}
