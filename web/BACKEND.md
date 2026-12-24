# Local PostgreSQL verification

The Next.js preview uses fictional in-memory choices. It never connects to this test database. No login, protected workspace, email delivery or durable storage is enabled. No environment variables are needed. Leave .env.example empty and keep local overrides in ignored .env.local. The isolated runner has a separate explicit mode described below.

## Reproduce from web/

Install with the README lockfile command. Run `npm run test:db` with Node 26. Each run creates a fresh [PGlite](https://pglite.dev/docs/) database in memory, applies tests/claims.sql and both ordered migrations, then closes the database. No database port, credentials, Docker or reset command is needed. Never load tests/claims.sql into Supabase. It creates simulated auth functions and six synthetic principals solely for this test.

Run `npm run build` followed by `npm start -- -p 3314`. From a second terminal in web/ run `npm run test:session` and `npm run test:browser`. Stop the preview with Ctrl+C. GET and DELETE on /api/session must return 503 auth_unavailable, no-store and no cookie with or without fabricated credentials. If any check fails, keep the preview disconnected. Fix the migration or test in isolation and rerun against a fresh database.

## What the checks establish

- Real PostgreSQL grants, RLS and constraints run under transaction-local anon and authenticated roles. Each request checks its effective identity and verifies the role lacks superuser and BYPASSRLS privileges. The harness alone sets claims, assigns staff roles and simulates account deletion. Treat SQL connections with authority to choose claims as privileged.
- The application key is owner, college and cycle. Tasks reference all three. Only personal dates and task completion are mutable. Tests cover duplicate records, invisible reads, rejected inserts, zero-row cross-account updates and deletes, invalid links and deletion cascades. A zero-row result must never be reported to a student as a successful edit.
- Only a published projection is readable by visitors. Immutable editor submissions, operator-assigned duties and append-only decisions live in eger_private. Keep this schema outside the Data API. A simulated aal2 claim plus a matching duty is required. The decision function pins its search path and checks the caller. No privileged key belongs in a browser.
- A different reviewer checks source and cycle or returns a submission with a reason. Only a third publisher can copy approved fields into the sample catalog. These are local test decisions only. The .invalid source restriction, 90-day freshness window and separate publisher duty are provisional test choices. No external source is verified. The first migration supports initial publication only.

## Before handling private records

Repeat these checks on the target Supabase Postgres version with actual Auth, API grants, exposed schemas and two test sessions. Verify server-side identity, anonymous sign-in settings, MFA, expired and revoked sessions, logout, cookie and CSRF controls, concurrent decisions, staff offboarding, and safe error handling. Audit privileged roles separately. Test deletion, export, retention and restoration, including staff audit references, before onboarding. A local cascade alone cannot establish erasure from backups.

See [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) and [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

## Real local Supabase CI checkpoint — 24 December 2026

The [development-branch test run](https://github.com/Abdu-Pro/eger_platform/actions/runs/51473412138) succeeded on the standard GitHub-hosted Ubuntu runner at `713a4be`. CLI 3.8.0 was checksum-verified, the standard Docker runtime started, the local endpoints were verified as loopback-only, and the temporary stack stopped at the end. The dependency audit reported zero known vulnerabilities at that point.

- All 32 synthetic Auth/PostgREST checks passed against the actual local service: two separate identities, public catalog read-only access, disabled anonymous sign-up, duplicate prevention, own-plan/task mutations, cross-account read/update/delete and owner-forgery rejection, invalid links/tasks, private editorial schema exclusion, invalid bearer denial, logout and revoked refresh denial, persistence across fresh sessions and owner-scoped cascading deletion.
- The workflow uses a public repository standard runner, minimal read-only GitHub permissions, immutable checkout action SHA, no production secrets or uploads, no deploy job, and synthetic test configuration only. The generated `supabase.lock` records exploratory experimental-runtime service pins; the successful workflow uses the standard Docker runtime with the exact checksum-verified CLI version instead. No real data or hosted project is connected.
- The 0.3.0 API checkpoint did **not** make the Next.js preview authenticated: it still resets on refresh and the session endpoint fails closed. Actual app/server authentication integration, cookie/CSRF and token-expiry enforcement, staff MFA and live editorial authorization, abuse controls, backup/restore and erasure, legal/privacy review, real catalog validation, and broader security testing remain release gates. Logout revocation of a refresh token does not demonstrate immediate invalidation of an already-issued access token.

## Isolated Next.js student test

The default Windows app stays disconnected. In the isolated workflow, the same production build starts a second time on 127.0.0.1:3314 after the preview tests stop. Only the second process receives a generated fixture password, run identifier, loopback API URL and public project key. No hosted project or email delivery is needed. Do not set these values in a developer shell or expose this process. Anyone with access to the runner's test interface can select either synthetic student.

1. Use the development branch's **EGER isolated backend tests** workflow. It runs on source, configuration, migration, test and dependency changes. Review the online checks in SECURITY-CHECKLIST.md first.
2. The workflow exercises the default preview, then starts the disposable Docker stack and checks the Auth image. It inserts four fictional catalog projections plus the API fixture directly for tests. This seed bypasses the editorial workflow. The staff preview stays disconnected.
3. The browser opens Account, selects a synthetic student and visits /student. Save a college, complete or reopen tasks and save or clear each target. Sign out and sign in again during the same run to verify persistence. The in-memory My plan route stays independent. The second student starts with separate records.
4. Only three checked PNGs of fictional screens are retained for one day on a successful run. The artifact is public. Never add traces, session exports, unfiltered logs, arbitrary screenshots or student content. The runner disposes of the database at the end.

The Node server calls Supabase Auth directly through the official SDK and checks getUser with the access token on every private request. It verifies the email belongs to a fixture and scopes PostgREST operations to the provider's user ID under RLS. Only a short-lived HttpOnly, SameSite Strict, host-only access cookie is sent to Chrome. HTTP is limited to the fixed loopback test origin. No refresh token is sent to the browser or retained for renewal. Expiry requires signing in again. Logout asks Auth to revoke the current session and clears the cookie even if revocation cannot be confirmed. A captured access token may remain valid until expiry.

Before real use, replace the synthetic chooser, require HTTPS and Secure cookies, validate recovery, revocation and rate limits, review private caching and shared-device behavior, and confirm privacy, retention and account controls. Neither a fixture picker nor a successful test run establishes production identity assurance.

## Isolated account lifecycle (0.5.0)

The same test-only process now accepts a third generated fixture, Student C, and uses the local Mailpit inbox for signup confirmation and recovery. The ordinary app never connects to this infrastructure. Only the isolated workflow may enable credential forms. The runner config permits email confirmation and one-minute proof expiry, with a two-minute access-token lifetime. The local Docker gateway serves the templates; restarting only the disposable Auth container after gateway startup resolved a template initialization race. This is not a production configuration.

The browser submits one-time proofs from a fragment to a fixed same-origin POST endpoint. They are removed from the address bar before submission; the tests do not print mail bodies, credentials or proofs. The provider validates the proof and account. A password change requires fresh sign-in credentials; recovery uses a validated single-use grant. Successful updates clear the application cookie and ask Auth to revoke sessions globally. The test verifies rejection of a previously valid refresh token and old credentials, and persistence of saved data. Already-issued access JWTs may remain valid until expiration; do not claim instant invalidation. The runner also exercises a simple process-local, fixed-fixture request limit.

The successful [CI run 51633449499](https://github.com/Abdu-Pro/eger_platform/actions/runs/51633449499) used actual Auth 2.200.0; local email confirmation and recovery, invalid/expired/replayed proofs, origin and input rejection, password changes and previous refresh revocation passed. Only the four preselected fictional UI screenshots are uploaded after checks; no email screenshots or browser traces are published. See CHECKPOINT.md for counts.

Before real accounts: design public registration and pre-account takeover prevention, verified sender and domain, privacy notice/consent, production HTTPS/Secure cookies, robust distributed abuse controls and timing-based enumeration tests, account deletion/export and backup lifecycle, staff MFA and offboarding, and a targeted security/privacy review. The fixed test addresses and single disposable process do not establish those production controls.
