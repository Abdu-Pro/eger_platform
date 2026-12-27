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

const pathways = {
  sat: [
    "College Board",
    "Work on algebra, advanced math, data analysis or geometry. For reading and writing, start with evidence, structure, expression or conventions.",
    "Use a phone to review a lesson. For Bluebook practice and test day, arrange an approved device. Ask about lending at least 30 days ahead. Approval and local seats are uncertain.",
    [
      [1, "Free Khan Academy lessons"],
      [2, "Student Question Bank"],
      [3, "Bluebook full practice"],
      [8, "Approved devices"],
      [9, "Device lending"],
      [7, "Find a centre"],
    ],
  ],
  toefl: [
    "ETS",
    "Try a free TestReady activity. Listen for the main point and summarize it aloud, then check the detail you missed.",
    "Check centre vs Home Edition acceptance and technical requirements. ETS introduced a 1–6 scale in 2026. Keep the exact scale the college names, including older 0–120 requirements. Ask before interpreting a threshold.",
    [
      [12, "TOEFL preparation"],
      [13, "Testing options"],
      [23, "Score scales"],
      [25, "Delivery"],
    ],
  ],
  ielts: [
    "IELTS",
    "Choose a free Academic sample. Outline a response to a chart, then check whether you described the main change accurately.",
    "Confirm Academic rather than General Training, and ask which delivery formats count. Verify Ethiopia centre, ID, availability and fees with the operator.",
    [
      [15, "Free Academic samples"],
      [14, "Academic format"],
      [16, "Ethiopia centre search"],
      [18, "Sending results"],
    ],
  ],
  det: [
    "Duolingo",
    "Use the free practice test to learn the format. Review one response for clarity and practice explaining an idea aloud.",
    "Check a compatible computer, camera and microphone, phone camera, quiet room, ID and reliable connection. A directory listing alone cannot establish college acceptance.",
    [
      [19, "Free readiness practice"],
      [20, "How practice works"],
      [21, "Test rules"],
      [22, "Institution directory"],
    ],
  ],
} as const;
const urls: Record<number, string> = {
  "1": "https://satsuite.collegeboard.org/practice/khan-academy",
  "2": "https://satsuite.collegeboard.org/practice/student-question-bank",
  "3": "https://satsuite.collegeboard.org/practice/practice-tests/bluebook",
  "5": "https://satsuite.collegeboard.org/sat/registration/international-testing/fees",
  "6": "https://satsuite.collegeboard.org/sat/registration/fee-waivers/fee-waiver-eligibility",
  "7": "https://satsuite.collegeboard.org/sat/test-center-search",
  "8": "https://bluebook.collegeboard.org/students/prepare-your-device/approved-devices",
  "9": "https://satsuite.collegeboard.org/sat/device-lending",
  "10": "https://satsuite.collegeboard.org/sat/dates-deadlines",
  "11": "https://satsuite.collegeboard.org/scores/score-release-dates",
  "12": "https://www.ets.org/toefl/test-takers/ibt/prepare.html",
  "13": "https://www.ets.org/toefl/test-takers/ibt/about/testing-options.html",
  "14": "https://ielts.org/take-a-test/test-types/ielts-academic-test",
  "15": "https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test",
  "16": "https://ielts.org/test-centres?city=all&country=eth&expanded=true",
  "18": "https://ielts.org/take-a-test/your-results/getting-and-sharing-your-results",
  "19": "https://www.englishtest.duolingo.com/en/readiness",
  "20": "https://blog.englishtest.duolingo.com/duolingo-english-test-sample-test/",
  "21": "https://testcenter.zendesk.com/hc/en-us/articles/360052828331-Test-Policies-Rules-and-Requirements/",
  "22": "https://www.englishtest.duolingo.com/test_takers/accepting_institutions",
  "23": "https://www.ets.org/toefl/test-takers/ibt/scores/understand-scores.html",
  "25": "https://www.ets.org/toefl/test-takers/ibt/scores/get-scores.html",
};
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
