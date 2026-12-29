import { config } from "@/server/student";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { runtimeMode } from "@/domain/runtime-mode";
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
  if(runtimeMode(process.env,h.get("host"),h.get("x-forwarded-host")) === "closed") notFound();
  const connected = Boolean(await config());
  return (
    <html lang="en">
      <body>
        <Workspace connected={connected}>{children}</Workspace>
      </body>
    </html>
  );
}
