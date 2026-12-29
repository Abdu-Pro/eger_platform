# Staging decision and rehearsal

**Owner-only staging update:** Use the [isolated gateway runbook](staging/README.md) for Legacy Free. The historical credit-plan visibility assumption below does not apply. Hosted access has not been tested.

Gate D preparation • 29 December 2026 • original proposal

## Decision

Keep the disposable GitHub Actions Supabase environment for authenticated testing at $0 incremental spend within the existing arrangement. For the first owner-only network test after approval, choose **Netlify Free with private visibility on every URL**, initially with the disconnected fictional preview. Add **one separate Supabase Free project** only when the hosted authentication boundary is ready for review. Proposed combined base price $0/month. A private frontend does not protect a Supabase endpoint. No student or real editorial data on these services.

Prices below are USD before taxes, extras or domain and email charges. Recheck at approval, including account eligibility and regional terms. No payment method, auto-recharge, additional paid units or automatic upgrades.

| Option | Included scope and limit | Decision |
| --- | --- | --- |
| [Netlify Free](https://www.netlify.com/pricing/) | $0, shared team allowance of 300 credits/month, hard stop. Production deploy 15, functions 10/GB-hour, delivery 20/GB, requests 2/10,000. Four production deploys, 2 GB, 3 GB-hours and 50,000 requests would consume 140 credits assuming no other use. | [Commercial work permitted](https://www.netlify.com/blog/introducing-netlify-free-plan/). [Private access](https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/) on Free and $9 Personal is owner-only. Quota exhaustion can interrupt other sites on that team. Verify remaining credits before use. |
| Netlify Pro | Starts at $20/month for 3,000 credits, unlimited members. | Potential later private multi-reviewer hosting. Shared passwords are unsuitable for accountability. Keep auto-recharge off. No paid plan approved. |
| [Vercel](https://vercel.com/pricing/) | [Hobby](https://vercel.com/docs/plans/hobby) $0, 100 GB fast transfer and 1M CDN requests. Pro starts at $20/month with $20 usage credit, subject to metering. | Hobby [terms](https://vercel.com/legal/terms) limit use to personal or noncommercial projects and address model training on Hobby/trial content. [Standard protection](https://vercel.com/docs/deployment-protection) excludes production domains. Avoid for this pilot. |
| [Supabase Free](https://supabase.com/pricing) | $0, two active Free projects, pause after one inactive week. 500 MB database/project, 1 GB file storage, 5 GB egress and 5 GB cached egress, 50,000 MAU. Verify organization quotas and free slots. | Use one isolated slot only. Export your own backups. A paused project is unsuitable for reliable live access. Pro starts at $25/month with $10 compute credit covering one Micro and seven days of daily backups. More projects can add compute charges. |

[Credit meter](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) • [Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) • [Build runtime](https://docs.netlify.com/build/configure-builds/available-software-at-build-time/). Test the exact Node 26.15.1 build and compatible function runtime separately. Record adapter version, region and cold start. GitHub Pages can continue serving the original site but cannot run these server routes.

## Two independent decisions

1. The owner designates an admissions and international-aid reviewer independent of the author, plus a distinct publisher. Record role, scope, conflict check, exact revision and date privately. Obtain approval before any access or sharing. Review evidence separately from software testing. Keep unresolved claims withheld. Real decisions remain disabled.
2. Separately approve the staging owner, exact commit, provider, project isolation, region, retention, synthetic-only scope and $0 ceiling. Specify whether this covers only the disconnected host or also the isolated database. No approval covers a public URL, participant contact, real accounts or a later production change.

## Current boundary and checks

Run from web with the lockfile. Use two terminals, with the second starting after the server is ready.

```sh
npm ci --ignore-scripts --no-fund
npm audit --ignore-scripts --audit-level=moderate
npm run lint
npm run typecheck
npm test
npm run test:db
npm run build
npm start -- -p 3314
```

```sh
npm run test:session
npm run test:browser
```

Open http://127.0.0.1:3314/ and follow Colleges. The isolated workflow adds disposable Auth, PostgREST, staff MFA, direct owner and cross-account requests, token revocation, recovery, erasure and withholding checks. Only fictional fixtures are eligible. No secrets in logs or artifacts.

**Hosted sign-in is blocked by design.** src/server/student.ts requires GitHub Actions, loopback, shared test credentials and fixture identities. The HTTP cookie and hardcoded origin are local only. The privacy and exam migrations require synthetic identities and refer to managed Auth tables. Never set CI flags to simulate hosted mode, copy the CI seed, grant managed schema privileges to bypass incompatibilities, or run a production migration from this checklist. A separate reviewed hosted adapter, supported deletion flow, compatible migrations and role provisioning must precede connected staging.

## Runbook after separate authorization

1. Freeze an exact green SHA. Record operator, rollback owner, previous working deployment and migration versions. Use a clean code-only checkout of web. Exclude local research, test results, .env files, backups and all fixture credentials. Disable automatic Git deploys and preview creation. Configure team default private visibility **before** the first upload. If protection cannot precede upload, stop. Use a dedicated staging hostname. Leave live DNS, repository publication settings and Pages untouched.
2. Use separate project IDs, database, key sets, SMTP sink, log destinations and cookies for staging and production. Keep CI disposable. Pass only the approved public project identifier and publishable key where necessary. Keep secrets in scoped server stores, never NEXT_PUBLIC, client bundles, source maps, browser storage or untrusted builds. No service role in a user request. Require staff MFA, least privilege, backup operator, tested factor loss and immediate offboarding. Rotate and revoke on exposure, invalidate sessions and inspect logs.
3. First test the disconnected build with no application secrets. Verify anonymous denial from a clean browser at site, direct deploy URL, assets, previews, route handlers and cached pages. Confirm authenticated owner access and private no-store on sensitive responses. Check HTTP to HTTPS, certificates, redirect loops, headers and session separation. If any path bypasses the host gate, disable the staging project. An authenticated operator must still see fixture sign-in disabled.
4. For connected staging only after review, verify the **empty** target ref against a written allowlist and reject the live ref. Inventory extensions, grants, RLS, definer search paths, migrations and outbound integrations. Rehearse additive migrations in a disposable copy and verify direct anonymous, student A/B and staff reads and writes. Disable open signup and external mail. Use individual invited synthetic identities and an isolated mail sink. Validate provider identity server-side on every private operation. Never infer staff rights from client metadata.
5. Configure one exact HTTPS Site URL and [allowlisted callbacks](https://supabase.com/docs/guides/auth/redirect-urls) on that origin only for implemented confirmation and recovery routes. No wildcard previews, user-controlled hosts or arbitrary next URLs. Require PKCE or a verified provider flow, single-use expiry, server-managed Secure/HttpOnly host-only cookies with Path=/ and appropriate SameSite, exact Origin on mutations and CSRF defenses. Exercise invalid, replayed and expired links, logout failure, fresh login, forged owner and direct API requests. JWT expiry and refresh revocation differ. Test denied access even with a previously valid token.
6. [Built-in SMTP](https://supabase.com/docs/guides/auth/auth-smtp) is team-only and limited to two messages per hour. It is unsuitable for a pilot. Confirm [provider limits](https://supabase.com/docs/guides/auth/rate-limits) and enforce shared server-side limits by account and trusted client IP for login, reset, confirmation, export and deletion. Use generic responses, exponential backoff, bounded inputs, 429 and Retry-After. Never trust arbitrary forwarding headers. Test two networks and shared-IP fairness. Monitor 401/403/429, 5xx, latency, credit use, provider failures and stale content. Redact tokens, links, cookies, identities, request bodies and query strings. Confirm alerts reach named support and privacy owners.
7. **Rollback trigger** — any public exposure, owner mismatch, loss, corrupt deadline, unbounded spend, mail escape or broken core flow. Restrict access and pause writes and email first. Preserve redacted incident times and SHAs. Restore the last verified compatible immutable build, or keep the first staging host disabled. Do not reverse a destructive migration in place. Use a tested forward repair or quarantined restore. Repeat access, login, save, deletion and stale-content checks before reopening. Record actual recovery time and owner decision.

## Restore and retention

Proposed synthetic-only policy pending owner review: discard test records after each run, expire CI images in one day, keep minimal redacted operational logs and encrypted rehearsal backups for at most seven days. Confirm actual provider retention and deletion options first. No production retention, jurisdiction, minors' consent or transfer policy is assumed. Require qualified privacy review before personal data.

- Before migration and daily during a connected rehearsal, the operator exports roles, schema and data using the [provider guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Encrypt off-site, separate keys, verify integrity, restrict restores and record the cutoff. [Database backups](https://supabase.com/docs/guides/platform/backups) do not restore object bytes. Separately inventory Auth, settings, secrets, uploads and excluded managed schemas. Never assume a logical dump captures them.
- Restore into a different empty quarantined target with mail, workers and access disabled. Verify schema versions, owner counts, grants and RLS. Replay post-backup erasures from a separately protected minimal ledger before exposure. Revoke old sessions, purge caches and attachments, verify deleted A remains absent and B retains only B's data. Validate exports and reconcile drift. Destroy the temporary target and record proof of expiration. Retain erasure markers only through the longest recovery window and verified purge.
- Aim for at most 24 hours lost and four hours to recover in synthetic staging. Measure both in a hosted drill before acceptance. The in-memory tests/recovery.mjs snapshot proves local PostgreSQL data replay with simulated identities only. It does not test provider backups, key management, send suppression or disaster recovery times.

## Five-person moderated checklist

No recruitment or invitations. Use the fictional preview in five independent clean browser contexts. Before any session obtain approval, appropriate consent and a privacy-safe setting. No personal details, scores, financial information or recordings. An operator can present the preview without sharing host credentials.

- [ ] Tester can use keyboard only, visible unobscured focus, zoom to 200%, reflow at 320 CSS px, dark/light, reduced motion and landscape. Check NVDA/Chrome and TalkBack/Chrome announcements, labels, errors and focus after navigation. Measure contrast (4.5:1 body, 3:1 large text and controls), target size and zoom under [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Automated results alone do not establish conformance.
- [ ] Begin at Discover. Ask “Find two options, explain what aid each might offer, and show when you would act. What still needs checking?” Then ask “Show how you would keep a testing task for one college.” Avoid coaching. Use the in-memory college checklist for the task. A guest exam schedule cannot be privately saved. Verify persistence independently in isolated CI.
- [ ] Measure cold and warm runs on real entry-level Android and a second phone, actual mobile internet and interrupted service. Record visible useful content and time to interact, retries, keyboard, font loading, layout and data use. Run tests/staging.mjs three times as a lab comparison (390×844, 150 ms latency, 1.6 Mbps, 4× CPU slowdown). Goal ≤3 seconds to useful content. Check first viewport separately. Local filtering after disconnection is not offline navigation.
- [ ] Keep only anonymous rows P1–P5 with time, aid understood, separate deadlines, task completion, unknown interpretation, error and suggested improvement. Clear state between sessions. Pass if at least four independently complete within five minutes and nobody interprets unknown as exclusion or guaranteed aid. Stop on any privacy issue. Correct, rerun and document blockers before a controlled pilot.

Require current evidence review, independent security review with no unresolved critical/high findings, consent and usability results, real-device checks, a hosted rollback drill and owner plus backup sign-off before considering a release candidate. A release still requires explicit approval.

## Five-person pilot addendum · v1

Run the timed baseline above first. Use separate follow-up trials with fictional records, without collecting identities or personal dates.

1. From Discover find two colleges, open My Colleges and resume a checklist. Add two more to comparison. Try a fifth, reorder and remove one, then clear. Verify dates, costs, eligibility and the original task. Ask which claim needs checking and whether tuition includes living costs.
2. On a physical phone, download the public text file, turn off connectivity and reopen it from Downloads after closing the browser. Find an exam resource, identify when the copy goes stale and explain which actions need a connection. Try refreshing offline, reconnect, replace and remove old copies including Trash.
3. Repeat with keyboard and screen reader. With consent, use isolated fixtures on a shared test device to confirm a second user cannot see a prior selection or private progress. Public files survive sign-out. Check that nobody mistakes downloaded dates for live advice.

Require four of five unaided successes per scenario. Any private disclosure, misleading eligibility, lost task or inaccessible core action blocks progression. Record follow-up outcomes separately from the five-minute baseline. No private offline storage, queued edits or background sync in v1.
