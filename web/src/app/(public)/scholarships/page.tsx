import { guardPage } from "@/server/owner-access";
import { Head } from "@/components/ui";
import { cycle } from "@/domain/catalog";
import { catalog } from "@/server/catalog";
import { Award } from "@/features/public/funding";
export default async function Page() {
  await guardPage("/scholarships");
  const {items} = await catalog();
  return (
    <>
      <Head
        title="Scholarships and funding"
        label={"Fictional examples · " + cycle}
        copy="Full tuition is not a full ride. Check living costs, travel and fees before comparing offers."
      />
      <p className="notice neutral-notice">
        Sample evidence only. Unknown means there is no confirmed answer.
        Eligibility is never inferred from a missing source.
      </p>
      <div className="funding-grid">
        {items.map((item) => (
          <Award item={item} list key={item.id} />
        ))}
      </div>
    </>
  );
}
