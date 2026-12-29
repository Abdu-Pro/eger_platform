import { guardPage } from "@/server/owner-access";
import { Compare } from "@/features/public/catalog";
import { catalog } from "@/server/catalog";
export default async function Page() {
  await guardPage("/compare");
  const {items,connected} = await catalog();
  return <Compare items={items} connected={connected}/>;
}
