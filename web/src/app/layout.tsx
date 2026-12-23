import { Workspace } from "@/components/workspace";
import "./studio.css";
import "./app.css";
export const metadata = {
  title: "EGER · Admissions preview",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Workspace>{children}</Workspace>
      </body>
    </html>
  );
}
