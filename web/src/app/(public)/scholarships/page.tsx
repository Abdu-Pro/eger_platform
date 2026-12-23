import { Head } from "@/components/ui";
import { colleges, cycle } from "@/domain/catalog";
import { Award } from "@/features/public/funding";
export default function Page() {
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
        {colleges.map((item) => (
          <Award item={item} list key={item.id} />
        ))}
      </div>
    </>
  );
}
