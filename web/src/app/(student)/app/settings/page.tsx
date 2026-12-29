import { guardPage } from "@/server/owner-access";
import { Preview } from "@/components/ui";
export default async function Page() {
  await guardPage("/app/settings");
  return (
    <Preview
      title="Privacy and appearance"
      copy="Choose a theme in the header. Your shortlist and tasks stay in memory only. Reload to clear the preview."
    />
  );
}
