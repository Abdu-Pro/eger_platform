import { config } from "@/server/student";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { runtimeMode } from "@/domain/runtime-mode";
import { ownerAccess } from "@/server/owner-access";
import { Workspace } from "@/components/workspace";
import "./studio.css";
import "./app.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "EGER · Admissions preview",
  robots: { index: false, follow: false },
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const mode=runtimeMode(process.env,h.get("host"),h.get("x-forwarded-host"));
  const ownerStage=process.env.EGER_MODE === "owner-interactive-stage" && await ownerAccess();
  if((mode === "closed" || process.env.EGER_MODE === "owner-interactive-stage") && !ownerStage) notFound();
  const connected = !ownerStage && Boolean(await config());
  return (
    <html lang="en">
      <body>
        <Workspace connected={connected} ownerStage={ownerStage}>{children}</Workspace>
      </body>
    </html>
  );
}
