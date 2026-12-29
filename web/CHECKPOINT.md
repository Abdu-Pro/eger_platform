# Development checkpoint Â· Admissions foundation

Base commit `59d947a26317d241dd9b819ea31a69174b23183d`. Development branch `develop/eger-2-foundation`. The application lives under `web/`. Use the [local setup](README.md) to run the preview.

## 0.15.0 · Development checkpoint

Use Node 26.15.1 and the committed lock. In web run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:session`, `npm run build`, then `npm start -- -p 3314`. Open http://127.0.0.1:3314/ and run `npm run test:browser` from a second terminal with Chrome. Use the existing isolated CI workflow for provider, two-student and editorial checks.

Release scope includes 2–4 comparison, My Colleges and public offline reading. Real profiles remain gated by evidence, independent review and publication. Keep private task sync out of v1 pending a dedicated v1.x security review. Next verify the synthetic protocol on real phones before a release decision.

## Verified on Windows

- Production compilation, static generation, ESLint, TypeScript and four domain tests passed.
- Chrome checked 14 routes at 320, 390, 768 and 1440 CSS pixels in light and dark mode. All 112 combinations returned HTTP 200, applied the requested system appearance, displayed one main heading and passed the page-width check.
- Eight walkthroughs exercised keyboard skip navigation, theme switching, discovery search, empty and filter states, the two-college comparison limit, seven criteria, evidence disclosure, saving, checklist changes and reset on reload. No external HTTP requests or uncaught page errors were observed by the suite.

## Outstanding

No physical mobile device, screen-reader, non-Chromium browser or full accessibility audit is covered. Account and staff routes are simulations. Guide and scholarship screens are preliminary. Validate destination and audience before sourcing real requirements. Require independent privacy review, access controls, ownership tests and deletion safeguards before handling student records.

## College profiles and funding evidence

This development milestone builds on foundation commit 12969ba. The four fictional college profiles and scholarship directory share evidence states and coverage for tuition, living costs, travel and fees. A reviewed sample statement is distinct from official verification. There is no official verification integration.

The production browser suite visits 14 route templates with three additional profile examples at 320, 390, 768 and 1440 CSS pixels in both appearances. That gives 136 page checks and eight runs each of the original planning journey and the new funding journey. The latter checks missing evidence using the keyboard, a specific award exclusion, reviewed and prior-cycle details, saving from the profile and reset on reload. Eight domain tests cover the catalog rules. See README.md for reproduction.

These are local Chrome checks with synthetic data. Source ingestion, staff approval, authenticated storage, real student records and deployment remain outside this milestone.

## Application planner (internal 0.2.0)

Based on 4979f6a on develop/eger-2-foundation. Run the commands in README.md from web/. Start at Discover and follow the application planner walkthrough. Only fictional Fall 2027 choices are supported. The reducer keeps each college and cycle unique. Personal dates and task changes never update catalog evidence. Reloading clears all records.

Lint, type checking, 14 domain tests and the production build passed. Local Chrome covered 17 page examples at 320, 390, 768 and 1440 CSS pixels in both themes (136 page checks). The planning, funding and expanded checklist journeys ran once per configuration (24 walkthroughs). Coverage includes keyboard toggles, target warnings, cancellation, confirmed removal, independent progress and refresh.

Next recommended check is a physical phone and screen reader walkthrough. Review ownership and privacy controls before implementing persistent records. This preview has no authentication, protected storage, live data or submissions.

## Local backend foundation (internal 0.3.0)

Based on b40c508 on develop/eger-2-foundation. Embedded PostgreSQL 19.0 via PGlite 0.6.4 passed 17 policy and integrity tests. Four HTTP checks verified unavailable session and logout responses. Lint, type checking, 14 domain tests, the production build and 136 Chrome page checks with 24 walkthroughs passed. The Studio preview stays disconnected. See BACKEND.md for reproduction and remaining Supabase Auth, API and privacy gates.

## Internal 0.4.0 student integration

[Run 51550495137](https://github.com/Abdu-Pro/eger_platform/actions/runs/51550495137) verified the application at 9ce7185 with Supabase Auth 2.200.0 and Chrome 158.0.8127.88. The audit found zero known npm vulnerabilities. Lint, type checking, build, 14 domain tests, 17 database tests, six disabled-session checks, 136 preview page checks, 32 direct Supabase checks and 38 application checks passed. The latter include two students, failed requests, authentication, separate targets and tasks, reload, logout, fresh login, expiry, and four widths in light and dark mode.

See BACKEND.md for the isolated test steps. Production sign-in, staff integration and durable storage beyond the runner remain out of scope. Next review shared-device and account recovery behavior before extending authentication beyond test identities.

## Internal 0.5.0 account lifecycle

[CI run 51633449499](https://github.com/Abdu-Pro/eger_platform/actions/runs/51633449499) passed at 8b673ad on 24 December 2026. The unchanged lockfile dependencies reported zero known npm vulnerabilities; lint, type checking and production build passed. The verified suite covered 14 domain, 17 database policy, seven disabled-session, 136 responsive preview, 34 actual local Auth/PostgREST, 38 isolated application and 35 account-lifecycle checks (281 counted checks, excluding preview walkthroughs). The branch remains an internal development checkpoint, not a release.

The isolated third synthetic account can register, confirm its local email, sign in, save a plan, change its password with fresh credentials, and recover through a single-use link. The test denies unconfirmed, invalid, expired and reused proofs, wrong passwords, external origins and caller-supplied addresses/redirects. A prior refresh token is rejected after recovery and the saved plan survives. The local per-process attempt limit is exercised; this is not a distributed production abuse-control system. The default preview remains disconnected.

See BACKEND.md and SECURITY-CHECKLIST.md for reproduction and production gates. No actual user accounts, email delivery to remote addresses, hosted project or deployment.

## Internal 0.6.0 staff authorization

[CI run 51645444710](https://github.com/Abdu-Pro/eger_platform/actions/runs/51645444710) passed at e3d06e5 on 24 December 2026. Exact lockfile dependencies reported zero known npm vulnerabilities; lint, typing, production build and all prior verification passed. The suite covers 14 domain, 19 database policy, eight disabled-session, 136 responsive preview, 34 actual student Auth/PostgREST, 15 staff enrollment, 38 isolated student application, 35 account lifecycle and 49 staff browser/RPC checks (348 counted checks, excluding preview walkthroughs).

Three independently provisioned fictional staff accounts use genuine TOTP to elevate from AAL1 to AAL2. The editor submits evidence, the reviewer approves it, and a distinct publisher creates only the public catalog projection. Guests, ordinary students, forged roles, password-only staff, unchecked evidence and premature or duplicate publication are denied. Removing the publisher's database role denies access with the same still-valid MFA token. The default preview remains disconnected; no real staff or users, deployment, or official institutional data. Staff enrollment/offboarding, authenticator reset, abuse controls, privacy and production review remain release gates.
## Internal 0.6.1 independent review corrections

Independent static review of d1166d3 flagged two insufficient assertions, staff logout confirmation, incomplete task completion, dynamic entry navigation, return reason, date-label and CI hygiene. Corrections are staged for real isolated CI. Token revocation must distinguish refresh-token invalidation, server identity verification, and access-JWT expiry; see [Supabase sessions](https://supabase.com/docs/guides/auth/sessions). CLI 3.8.0 archive SHA-256 pinned using the official GitHub release asset metadata. Exact-lock audit and CI verification remain required. No production identity, student data, release tag or deployment. Remaining gates: reviewed facts rendered from catalog, content correction/withdrawal, account export and deletion, actual production session/rate limits/MFA enrollment, release CI and image provenance, accessibility and operations.

[CI run 51664045036](https://github.com/Abdu-Pro/eger_platform/actions/runs/51664045036) passed at 31b3e46. 14 domain, 19 SQL, eight disabled-route, 136 responsive preview, 35 real provider, 15 staff enrollment, 41 student browser, 35 lifecycle and 59 staff browser/RPC checks = 362 counted checks. The fresh token expiry and distinct approved draft revocation regressions passed. Zero known npm vulnerabilities; no deployment.


## Internal 0.8.0 catalog candidate (2026-12-25 EAT)

Prior checkpoint: [v0.7.0 run 51665854429](https://github.com/Abdu-Pro/eger_platform/actions/runs/51665854429), 400 automated checks. Catalog now reads the published projection at runtime; the first slice is independent, date-only admission and aid evidence. Each date needs its own source; unknown or expired evidence cannot become a reliable deadline. A stale published record remains visible with the warning and existing saved plans remain accessible; new saves are rejected by the app and restrictive database policy. Fictional seeded fixtures are limited to disposable CI. Staff has no public write grants and publication remains transactional.

Candidate validation: repeat local lint, types, build, domain and SQL tests, pinned lockfile audit, disconnected responsive browser suite and real isolated Auth/PostgREST/browser checks on the exact pushed SHA. No deployment authorized. Remaining catalog work: immutable corrections/withdrawal, reviewed costs, aid eligibility and test policies, IANA zone/time precision, sourcing ten real colleges only after appropriate gates. Production privacy/identity/security and beta approval remain outstanding.


## Internal 0.8.1 candidate (2026-12-25 EAT)

Verified baseline: [v0.8.0 run 51675766457](https://github.com/Abdu-Pro/eger_platform/actions/runs/51675766457), 414 automated checks. The new migration preserves the stable college/cycle FK, archives publication snapshots with draft references (legacy snapshots have no invented attribution), and checks the exact current base revision under a row lock before replacement. Withdrawal clears active dates, prevents new saves with a restrictive RLS rule and removes public profile/discovery visibility without deleting private targets/tasks. Existing plans warn that information was withdrawn. Reinstatement is deliberately not implemented. Candidate requires green exact-SHA isolated CI before completion. Future scope: richer reviewed facts including costs and aid eligibility, date precision and timezone, production security and source validation.


## Internal 0.9.0 comprehensive evidence candidate (2026-12-25 EAT)

Baseline: [v0.8.1 CI 51773536747](https://github.com/Abdu-Pro/eger_platform/actions/runs/51773536747) passed 437 automated checks. The new migration constrains the comprehensive facts to closed keys, typed values, fictional source URL, individual checked date, and coherent aid status. Every fact requires review within 90 days; withdrawal clears all active facts; previous snapshots remain private. Admission and aid date-only values remain independent, and optional verified clocks use allowlisted IANA zones and exact US DST conversion to EAT, with ambiguous/nonexistent clocks rejected. Student reminders compare the EAT calendar date when time and zone are verified. Costs are explicit USD annual estimates, separate from aid coverage and eligibility (not a guaranteed award). Staff, public profiles, comparison and the student desk consume the reviewed projection. Exact-SHA isolated CI is required before marking complete. No production or real records.

## v0.11.0 verification candidate

The real draft dataset is retained privately outside Git and remains unapproved for publication. The code contains only source-host rules and fictional test claims. The isolated source queue cannot be promoted through the legacy publisher function. Local lint/typecheck/build, 18 domain and 29 SQL tests, and locked npm audit (0 known vulnerabilities) passed; CI verification required for the exact pushed SHA. Review scope includes official Supabase RLS/function guidance (https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/database/functions), Next.js advisories (https://github.com/vercel/next.js/security/advisories), and strict URL validation with no network retrieval. No dependencies, production hosts, real account services, or main branch changed.

Claude Pro independently reviewed the exact public candidate diff (no private packet or credentials); no access-control or public projection bypass was observed in that scope. Corrections address unsupported known clocks, recent revision selection, explicit conflict statements and override source order, fixed identity/round, isolated panel failures, default-off fixture mode, direct-insert attribution and freshness tests, and private output mode. Fresh CI required on corrected SHA; this is not independent content approval or a production security certification.

## Internal v0.12.0 candidate (2026-12-27 EAT)

Baseline: v0.11.0 [CI 51871857467](https://github.com/Abdu-Pro/eger_platform/actions/runs/51871857467), exact public SHA 8eef158532330fa1edf31102dbdcf205223ecc19. Claude Opus 5.6 read-only audit of a bounded public snapshot flagged revision ordering/latest visibility; whole-stream authorship separation; role and session revocation; immutable per-claim attestations and digest; conflict/historical/relative clock mapping limits; reserved legacy identities; fixture-only gating; concurrency test coverage. New code addresses these for the synthetic pilot slice. Real draft records stay private and cannot be reviewed or published. Prior-instance public catalog roles remain synthetic; existing legacy provider authority races are a future production gate, not claimed fully solved.

Candidate evidence: 35 SQL tests (29 baseline plus six pilot tests), 18 domain tests, lint/types/build; exact-SHA CI required for actual provider, concurrent review/rehearsal and deliberate lock/offboarding evidence. No approval of real college content, deployment, release tag or student identity. No dependency version change. Next: controlled validation and reviewed content mapping/learning pathways with independent approvals and production gates.

## 0.13.0 development checkpoint | 2026-12-27

From web, run npm ci, npm run build and npm start -- -p 3314. Visit http://127.0.0.1:3314/tests in preview. Try Pine Junction alongside Harbor. Distinguish the aid deadline, admission deadline and unknown score receipt rule. Compare English formats and try a 180-minute SAT week. No registration, score prediction or eligibility guarantee.

Local preview passed lint, typecheck, production build, 24 domain tests, 37 database checks, 10 disabled-session checks and 176 responsive page checks at 320/390/768/1440 in light and dark. See backend-ci.yml on the exact development commit for disposable provider results, including save, reload, removal, isolation, export and deletion. The migration requires the existing isolated fixture gate and live synthetic sessions. Never enable it for real applicants.

Next validation is a moderated five-person rehearsal with fictional examples. No participants or institutional data were used. Original educator-reviewed drills and an error notebook remain future work.

## 0.14.0 | Catalog readiness | 2026-12-29

Open /colleges in the default fictional preview. Compare admission and aid dates, then inspect each eligibility source. A funding route does not establish eligibility or an award. A private draft never supplies a public fact. The test guide no longer adds a sample format rule to connected records based on the college ID.

In isolated CI, use /staff/workspace with authorized synthetic accounts. Inspect conflicts, pending reviews, earlier revisions, unknown fields, prior-year costs and timing warnings. A source check is within its age window through day 90 UTC. Recheck volatile facts before use even inside that window. The summary is advisory. Existing database permissions, review decisions and fixture restrictions remain authoritative.

For offline operator validation with Node 26, run `node scripts/pilot-stage.mjs REGISTER OVERRIDES NEW_OUTPUT [CORRECTIONS]` from web. Supply absolute paths outside all checkouts. Never put inputs or outputs in Git, CI, static assets or logs. The optional corrections JSON maps existing college IDs to complete replacement claims by key. It stages a second revision in a disposable database, retaining prior claims. Treat the output as a dated private snapshot. Individual checked_on fields control age. Never advance a stale snapshot or treat a recreated ID as a durable approval.

Next gate: independent authorized human review of each exact revision, round, date, eligibility rule, test policy and cost year against primary sources. Return errors for correction, keep unresolved facts withheld and require a separate publisher decision. The current real-profile path supports neither approval nor publication. No production authority or live launch is implied.
