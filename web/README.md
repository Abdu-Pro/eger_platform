# EGER 2.0 web foundation

This folder contains the Next.js admissions preview. Run the app from `web/`. The static site at the repository root is separate.

## 0.15.0 · Compare, My Colleges and reading offline

Start at Discover and open Colleges. Pick 2–4 different colleges, use Earlier to change their order and Remove or Clear selection to adjust the table. My Colleges opens the same planner as Student desk. A comparison lasts for this tab's navigation only. Preview saves disappear on reload. In isolated tests, the authenticated list **is** the student's existing application list. Removing a comparison choice never removes an application. Use Privacy & data for confirmed plan removal.

In Colleges or Tests, open Offline reading and explicitly download the public text file. Open it in a text reader without a connection. Reconnect to refresh and manually delete obsolete copies, including from Trash. All sample claims are fictional. See [the pilot protocol](STAGING.md).

## Getting started

Use Node.js 26.15.1 and npm 11.21.3 for the tested configuration. Install from the committed lockfile on a fresh checkout. No environment file, external account or database is needed.

```sh
cd web
npm ci --ignore-scripts --no-fund --registry=https://registry.npmjs.org/
npm run dev
```

Open [Discover](http://127.0.0.1:3000/). Search for Northfield, clear filters, select Northfield and Harbor, then compare the two colleges. Save a college and open My plan. Select **Open checklist**. Mark the English requirement task complete and choose a personal target date. The target is separate from the sample college deadlines.

Use fictional inputs only. Search text can appear in the browser URL. Shortlists, tasks, target dates and appearance choices live in memory and reset on refresh.

## Local production verification

Stop the development server first. Run these commands inside `web/`.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start -- -p 3314
```

Open [the local production build](http://127.0.0.1:3314/). In another terminal in the same folder run `npm run test:browser`. The browser test uses installed Google Chrome through Playwright Core. Screenshots go to ignored `test-results/`. Stop the server with Ctrl+C.

## Try the application planner

Save two colleges. In **My plan**, open a checklist to start a draft for Fall 2027, the only sample cycle. Reopening it keeps your progress. Check tasks with Space and set separate admission and funding targets. Compare them with the fictional college deadlines. A personal target is a calendar day without a closing time or time zone. Unknown dates stay unknown.

Return to My plan and remove a bookmark. The application stays available. Choose **Remove plan** and press Escape to cancel, or confirm to erase its tasks and targets. Completion tracks checklist work only. Nothing is submitted. This workspace simulates a private student view in memory with no access controls. Use only sample data.

## Try the funding journey

Open **Browse scholarships** on Discover. Inspect the Harbor tuition award. Tuition is covered in full, living costs and travel are excluded, and fee coverage remains unknown. Open the profile and expand the stale living-cost estimate. The older source cycle is visible alongside its sample review date. Save Harbor, open My plan and refresh to clear the session.

The four synthetic profiles use a shared catalog. Admission and funding deadlines are independent. A date without a time or zone stays date-only. Missing sources cannot determine eligibility. An exclusion applies only to the named sample award. Sample reviews illustrate how evidence would be presented. No official records are checked and there are no application or publication actions.

## Structure and boundaries

- `src/app` contains public, student and staff route groups. These organize the UI only. The separate /student route requires a verified test identity in the isolated workflow.
- `src/features` contains the catalog, planning and editorial views. `src/domain` defines synthetic examples and selection rules.
- `src/components` provides the shared navigation, theme control and evidence disclosures. `studio.css` and `app.css` implement the light and dark palettes.
- Inter, Unbounded and Noto Sans Ethiopic are self-hosted in WOFF2 format. See the corresponding SIL Open Font License notices in `public/fonts`.

The default preview is disconnected. No real student information, publishing, institutional data feeds or application submissions are implemented. See [the checkpoint](CHECKPOINT.md) for verification scope.

## Isolated student desk

The [backend runbook](BACKEND.md) describes the CI-only account chooser, private /student route, persistent sample checklist, and synthetic signup, email confirmation and credential recovery. The Windows preview never accepts real credentials.

## Local database checks

Run `npm run test:db` after setup. With the production preview on port 3314 run `npm run test:session`. See [the backend runbook](BACKEND.md) for simulated identity boundaries and remaining security gates.

## Security review before changes

Follow the [development security gate](SECURITY-CHECKLIST.md) for code and dependency changes, including focused negative tests and current online advisory checks.

## Isolated editorial desk

Open staff content in the isolated CI app, then choose **Open isolated staff desk**. A synthetic role requires its pre-enrolled authenticator. The editor submits fictional evidence, a reviewer approves it, and an independent publisher completes the test projection. The default preview keeps access disabled. See BACKEND.md and CHECKPOINT.md for authorization boundaries, verified checks and remaining production gates.
## Test planning preview (0.13.0)

Open /tests from the preview bar. Compare fictional college rules, then try /tests/sat or /tests/english. Change a target and weekly minutes to preview an Ethiopian calendar-day schedule (Gregorian dates, East Africa Time). Print locally if useful. Guest edits do not transfer to private plans. Recheck the linked provider rules, costs and dates before making decisions.

Only the disposable synthetic pilot supports /student/tests. Open a private plan from a guide or the student desk. Save one plan per exam across colleges, update completion or confirm removal. College checklists are separate. No scores, credentials or notes belong in the planner.

See the [staging rehearsal and decision checklist](STAGING.md) for hosted blockers, recovery, mobile checks and the five-person fictional usability protocol.

## Explicit local execution mode

`npm run dev` and `npm start` use a loopback-only launcher that sets `EGER_MODE=local-preview` when no mode was supplied. Direct Next commands require that explicit mode. The launcher binds only to 127.0.0.1; the request Host check is a secondary guard, not proof of network isolation. Tunnels, reverse proxies and public binds are unsupported for local preview. Missing or unknown modes, provider-marked environments, conflicting forwarded hosts and non-loopback hosts fail closed. Isolated-CI authentication still requires the separate CI mode, exact loopback origin and protected credentials. Hosted student auth is not enabled by this guard.
