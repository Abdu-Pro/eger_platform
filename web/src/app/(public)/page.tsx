import { guardPage } from "@/server/owner-access";
import Link from "next/link";
import { Head, Panel } from "@/components/ui";
import Search from "next/form";
import { config } from "@/server/student";
export default async function Discover() {
  await guardPage("/");
  const desk = (await config()) ? "/student" : "/app/colleges";
  return (
    <>
      <Head
        label="College admissions · Ethiopian-founded product"
        title="A clearer way to college."
        copy="Explore options, understand funding, and organize applications in one place."
      >
        <Link className="button dark" href={desk}>
          Open student desk ↗
        </Link>
      </Head>
      <div className="detail-grid">
        <section className="overview">
          <div className="kicker">The EGER approach</div>
          <h2>Find. Compare. Prepare.</h2>
          <p>
            Make informed decisions with transparent requirements, costs and
            sources.
          </p>
          <Link className="button primary" href="/colleges">
            Explore colleges →
          </Link>
        </section>
        <div className="stack">
          <Panel title="Start a college search">
            <Search id="discover-search" action="/colleges">
              <label className="field">
                College name
                <input
                  name="q"
                  placeholder="Search sample institutions"
                  autoComplete="off"
                  maxLength={64}
                />
              </label>
              <button className="button primary">Search →</button>
            </Search>
          </Panel>
          <Panel title="Your next steps">
            <Link className="button secondary" href="/scholarships">
              Browse scholarships
            </Link>
            <Link className="button secondary" href="/compare">
              Compare 2–4 colleges
            </Link>
            <Link className="button secondary" href={desk}>
              Manage applications
            </Link>
          </Panel>
        </div>
      </div>
      <p className="notice neutral-notice">
        Every college, cost, deadline and source in this directory is fictional.
      </p>
    </>
  );
}
