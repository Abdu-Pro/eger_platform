# Development checkpoint · Admissions foundation

Base commit `59d947a26317d241dd9b819ea31a69174b23183d`. Development branch `develop/eger-2-foundation`. The application lives under `web/`. Use the [local setup](README.md) to run the preview.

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
