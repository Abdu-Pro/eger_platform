import Link from "next/link";
import { Head, Panel } from "@/components/ui";
export function Queue({ review = false }: { review?: boolean }) {
  return (
    <>
      <Head
        label="Editorial workspace · public preview"
        title={review ? "Review funding evidence" : "Content queue"}
        copy="Read-only fictional example. No staff authentication or publication."
      />
      <Panel title="Meadow Institute · 2027">
        <p>
          Funding evidence unknown. Obtain a dated source before independent
          review.
        </p>
        <Link
          className="button secondary"
          href={review ? "/staff/content" : "/staff/content/meadow"}
        >
          {review ? "Return to queue" : "Inspect record"}
        </Link>
      </Panel>
    </>
  );
}
