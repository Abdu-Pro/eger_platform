# EGER 2.0 web foundation

This folder contains the Next.js admissions preview. Run the app from `web/`. The static site at the repository root is separate.

## Getting started

Use Node.js 26.15.1 and npm 11.21.3 for the tested configuration. Install from the committed lockfile on a fresh checkout. No environment file, external account or database is needed.

```sh
cd web
npm ci --ignore-scripts --no-fund --registry=https://registry.npmjs.org/
npm run dev
```

Open [Discover](http://127.0.0.1:3000/). Search for Northfield, clear filters, select Northfield and Harbor, then compare the two colleges. Save a college and open My plan. Mark the English requirement task complete and choose a personal target date. The target is separate from the sample college deadlines.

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

## Structure and boundaries

- `src/app` contains public, student and staff route groups. These organize the UI only. All views are public previews.
- `src/features` contains the catalog, planning and editorial views. `src/domain` defines synthetic examples and selection rules.
- `src/components` provides the shared navigation, theme control and evidence disclosures. `studio.css` and `app.css` implement the light and dark palettes.
- Inter, Unbounded and Noto Sans Ethiopic are self-hosted in WOFF2 format. See the corresponding SIL Open Font License notices in `public/fonts`.

No authentication, real student information, publishing, institutional data feeds or application submissions are implemented. See [the checkpoint](CHECKPOINT.md) for verification scope.
