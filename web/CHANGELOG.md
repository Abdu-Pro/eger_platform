# EGER web development history

These versions track the internal preview. No GitHub release or tag accompanies this milestone.

## 0.15.0 · Shortlist, comparison and offline reading

- Compare 2–4 distinct current colleges in the order you choose. Review dates, testing, eligibility, cost and coverage separately. Small screens group colleges by requirement.
- Open My Colleges from Explore. Check status, deadlines and checklists without duplicating saved applications.
- Download an opt-in public reading copy. No offline private data or task sync.

## 0.9.0 â€” comprehensive reviewed catalog evidence

- Added a bounded structured fact vocabulary for US annual tuition, living, fees and travel costs; international first-year aid routes, eligibility, distinct coverage, SAT and English requirements. Every known field has a fictional source and individual checked date. Unknown and stale information stays explicit.
- Separate admission/aid date and closing-clock evidence supports allowlisted IANA US timezones, rejects ambiguous/nonexistent DST clocks, and displays the corresponding Ethiopian date/time. Date-only evidence stays date-only.
- Staff review shows each proposed fact. Corrections replace the entire evidence set intentionally, with legacy partial corrections blocked for comprehensive records; withdrawal clears all active facts. Existing student targets/tasks remain intact. Connected comparison and funding screens display source-backed costs and coverage.
- No real student data, verified real colleges or release deployment. Test-prep resources and real source validation remain future work.

## 0.8.1 â€” reviewed catalog corrections and withdrawal

- A corrected record requires independent editor, reviewer and publisher, the exact current base revision, and fresh source/cycle checks. Competing older revisions cannot overwrite a more recent publication.
- Withdrawal preserves the college/cycle identity and private plans, removes active dates and public discovery/profile visibility, and blocks new saves at the database boundary. An explicit warning remains in existing plans.
- Immutable internal publication snapshots and editorial events preserve previous evidence; direct public writes and history changes are denied. Real data, reactivation, comprehensive fact coverage, exact timezone deadlines and production remain future gates.

## 0.8.0 â€” connected catalog, first fact slice

- Connected the isolated public directory, profiles, comparison, funding listing and student planner to the same published catalog. Disconnected Studio remains an explicitly fictional preview.
- Staff may submit separate admission and aid date-only facts, each with a fictional source URL and shared review date/cycle. Independent review and publication precede visibility. Missing data stays unknown; records older than 90 days are stale, and new private saves of stale records are denied.
- Published identity stays stable. Correction/withdrawal history, fact-level costs/eligibility/test requirements, exact deadline zones and real source ingestion are subsequent gates. No real students, real colleges, production release or deployment.

## 0.7.0

- Isolated privacy desk: export all own saved cycles and checklist records, confirm before removing one application, and fresh-password plus explicit confirmation for deleting only the registered fictional C account.
- SQL deletion checks exact synthetic identity, live session and recent provider password authentication; owner rows cascade; an unexpired JWT cannot recreate deleted plans. Production provider deletion, backup and retention remain separate gates.

## 0.6.1

- Corrected test evidence: freshly authenticated expiry replay, permission-specific real RPC denials, and a new approved unpublished draft for role-revocation verification.
- Fixed fixture staff navigation and logout messaging, task completion idempotence, return-reason visibility, and fictional/UTC labels. Pinned the Supabase CLI archive digest; restricted test browser environment and sanitized startup diagnostics.
- Kept real content integration, production identity, rollback, and student privacy controls as separate gates.

## 0.4.0

- Connected the isolated student desk to local Supabase Auth and owner-scoped planning. Default preview behavior remains independent.
- Verified two synthetic browser sessions, planner persistence, negative requests, sign-out and expiry in the development workflow.

## 0.3.0

- Added versioned catalog and planner migrations, owner isolation and independent editorial decisions.
- Tested SQL in disposable PostgreSQL with synthetic claims. The session endpoint reports unavailable and the preview remains in memory.

## 0.2.0

- Added one application plan per fictional college and cycle, separate admission and funding checklists, personal targets and progress.
- Kept shortlist removal independent of application progress. Removing a plan requires confirmation.
- Added keyboard and responsive planner checks. Refresh still clears all workspace data.

## 0.1.0

- Introduced the Studio 04.4 web foundation, themes, Discover, Explore, Compare and the saved shortlist.
- Added fictional college profiles, funding breakdowns and evidence states.

## 0.11.0 â€” candidate

- Private, immutable source staging and exact institution-specific URL host validation. No automatic source retrieval or publication bridge.
- Rich deadline semantics (applicant-local, relative, conflict, explicit override) and separate current/historical cost years in a staff-only review panel.
- Local private research adapter uses the same migration constraints; synthetic CI checks permission boundaries and ensures no public projection.
- v0.10.0 was a private research milestone with no source-code release.

## 0.12.0 - private editorial review rehearsal candidate

- Review is bound to the exact latest immutable revision and all underlying source claim kinds, with recorded reviewer, timestamp, reason, source semantics and unresolved verdicts. Return requires a new revision.
- Lock stream head, current provider session and current role before a decision; deny prior authors across the same history. A different publisher can create only a private synthetic rehearsal receipt, never a public catalog row. Fixture gate defaults off; actual college drafts have no approval path.
- Preserve the meaning of date-only, historical, relative, applicant-local, conflict and unknown facts. Rehearsal disposition is a candidate/withheld report, not a publication. Prevent reserved pilot identifiers entering the legacy catalog route.
- No deployment; exact-SHA CI and local tests required before marking verified. Real source review, approved promotion mapping, production security, student validation and public release remain separate gates.

## 0.13.0 - exam planning pilot

- Compare fictional test policies, follow dated official resources and preview a bounded weekly schedule for SAT, TOEFL iBT, IELTS Academic or DET.
- Keep one owner-scoped plan per exam in the isolated pilot. Include it in account export and deletion. Preserve separate college verification tasks.

## 0.14.0 - private catalog readiness

- Preserve earlier revisions and display review blockers, evidence age and unresolved claims without granting any new permissions.
- Separate international aid eligibility, aid dates and admission dates on fictional Explore cards. Keep preview-only test format notes out of the connected catalog.
