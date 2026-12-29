import { catalog } from "@/server/catalog";
import { Head } from "@/components/ui";
import {
  exams,
  registration,
  receipt,
  sittings,
  todayEAT,
  type Exam,
} from "@/domain/exams";
import { Nav, Choices, Decisions, blank } from "./shared";
import { Editor } from "./editor";

import {pathways,urls} from "@/domain/resources";
import {Reading} from "@/features/public/reading";
function Source({ id, label }: { id: number; label: string }) {
  return (
    <a href={urls[id]} rel="noreferrer" referrerPolicy="no-referrer">
      {label} ↗
    </a>
  );
}
function Timing() {
  return (
    <section className="exam-path">
      <h2>Spring 2027 · SAT Weekend</h2>
      <p>
        College Board lists $68 plus a $43 international fee. Recheck before
        booking. Extras, ETB conversion, payment access and waiver eligibility
        remain unconfirmed.
      </p>
      <div className="exam-links">
        <Source id={5} label="International fees" />
        <Source id={6} label="Waiver rules" />
      </div>
      <p>
        Registration closes at 11:59 pm Eastern time. The next morning in Addis
        Ababa changes with US daylight saving.
      </p>
      <div className="exam-grid">
        {sittings.map(([day, regular, late, release]) => (
          <article key={day}>
            <div className="kicker">SAT · {day}</div>
            <dl>
              <dt>Register · {regular} ET</dt>
              <dd>{registration(regular)}</dd>
              <dt>Late · {late} ET</dt>
              <dd>{registration(late)}</dd>
              <dt>Scheduled student release</dt>
              <dd>{release}</dd>
            </dl>
          </article>
        ))}
      </div>
      <p>
        {receipt(sittings[0][3])} A March release comes after January
        applications. Ask whether a later report is allowed.
      </p>
      <div className="exam-links">
        <Source id={10} label="Registration calendar" />
        <Source id={11} label="Score release calendar" />
      </div>
    </section>
  );
}
export async function Hub() {
  const { items } = await catalog();
  const featured = ["pine-junction", "harbor", "northfield"]
    .map((id) => items.find((i) => i.id === id))
    .filter((i) => !!i);
  return (
    <div className="exams">
      <Head
        label="Test decisions · Ethiopia"
        title="Before you book a test"
        copy="Compare college rules, choose free practice and set one action you can finish this week."
      />
      <Nav />
      <Reading/>
      <div className="exam-grid">
        <article>
          <h2>Do I need the SAT?</h2>
          <p>
            Check optional and required policies, international costs and
            registration in Ethiopian time.
          </p>
          <a className="button primary" href="/tests/sat">
            Plan SAT preparation
          </a>
        </article>
        <article>
          <h2>Which English test fits?</h2>
          <p>
            Check accepted formats before comparing equipment, time and free
            practice.
          </p>
          <a className="button primary" href="/tests/english">
            Compare English tests
          </a>
        </article>
      </div>
      <Decisions items={featured} />
    </div>
  );
}
export function Guide({ exam }: { exam: Exam }) {
  const today = todayEAT(new Date());
  const [issuer, study, logistics, links] = pathways[exam];
  return (
    <div className="exams">
      <Head
        label="Free-first preparation"
        title={exam === "sat" ? "Digital SAT" : "English proficiency"}
        copy="Check the accepted format and score receipt rule with each college before you pay."
      />
      <Nav />
      <Reading/>
      <Choices selected={exam} />
      {exam !== "sat" && (
        <p>
          All three cover reading, listening, speaking and writing. Check the
          required minimum, exemptions and section rules separately. If internet
          or a second camera is unreliable, check an accepted centre option
          first.
        </p>
      )}
      <section className="exam-path">
        <div className="kicker">
          {issuer} · {exams[exam]} · Sources checked 27 Dec 2026
        </div>
        <h2>Start with one free activity</h2>
        <p>{study}</p>
        <p>{logistics}</p>
        <div className="exam-links">
          {links.map(([id, label]) => (
            <Source key={id} id={id} label={label} />
          ))}
        </div>
        <details>
          <summary>Before booking in Ethiopia</summary>
          <ul>
            <li>
              Ask each college for the exact format, waiver terms and last score
              receipt date.
            </li>
            <li>
              Check ID, equipment, power, connectivity, local seat, total cost
              and payment method directly with the provider.
            </li>
            <li>
              Allow for result review and delivery. Print your plan before going
              offline.
            </li>
          </ul>
        </details>
      </section>
      <Editor key={exam} plan={blank(exam, today)} today={today} />
      {exam === "sat" && <Timing />}
      <p>
        Provider guidance checked 27 December 2026. Verify current rules and
        costs at the linked source. No seat, waiver, test score or admission
        outcome is guaranteed.
      </p>
    </div>
  );
}
