# Hosted owner-only rehearsal — 2026-12-29

Scope: an isolated, temporary, free-plan Netlify Functions v2 gateway connected to a separate Supabase project. No production app, student account, admissions record, real catalog data or live-site deployment. This is a security/infrastructure milestone, not product release approval.

## Evidence

- Verified development CI for the reviewed gate (8cb1aa8667cc6e573cdb780f38646d236aebaf2d); pinned CLI audited with zero known dependency vulnerabilities at installation.
- Deployed the exact deterministic package, one function and no user-supplied static files. First disabled deployment: 14 requests across the canonical origin and immutable deploy alias each returned empty HTTP 403 with no cookie and private no-store caching.
- Pinned Supabase Site URL; no additional redirect URLs. Masked seven provider variables in the canonical deploy context only. Free Legacy did not permit custom Functions-only scopes; masked values were restricted to Builds, Functions and Runtime, excluding post processing. No build or linked repository.
- Activated the generic login for a single owner fixture with verified TOTP. Ten anonymous checks confirmed root redirects to login, login renders, CSS and JSON reject guests, direct function and query-string routes do not expose content, and old/new immutable aliases reject requests.
- Owner confirmed successful password/TOTP sign-in, displayed the five fictional college rows and signed out from a real laptop browser. Independent read-only database aggregate: one synthetic user, one recent sign-in, zero remaining sessions, one verified factor, zero public application tables. No token, password, factor identifier or provider project identifier recorded here.
- Closed the gateway by switching mode to disabled and redeploying the same package. Twenty checks (five routes on four hosts including all three immutable deployment aliases) returned empty HTTP 403, no cookies and private no-store caching. Test account/configuration retained with no sessions for future explicitly approved rehearsals; gateway disabled.

## Not yet proven on a live host

The local/provider CI replay and expiry tests are not a live browser-cookie replay, elapsed-session timeout, physical mobile/accessibility trial or recovery drill. These remain open. Full application hosting, real catalog and student workflow, independent reviewer/publisher provisioning, pilot consent, external security review and release authorization are separate gates. Do not activate the gateway or deploy real data implicitly.
