# Expenses Bridge

A small web app to understand the spending in a shared [Tricount](https://tricount.com).
Paste the tricount's sharing link and the app loads the expenses live, lets you
categorize them, and shows where the money goes.

The UI is in Spanish. It's built for a two-person tricount (household expenses).

> **Status:** Phase 1 (live Tricount expenses) is in progress. See [Roadmap](#roadmap).

## What it does

- **Live data:** paste a link like `https://tricount.com/tABC123…` (or just the
  token) and the expenses load straight from Tricount. No manual export.
- **Expenses tab:** every expense with date, amount and who paid. Categories are
  written to Tricount, so both partners and the Tricount app show the same
  categories. "Solo este" tags one expense; "Todos con este nombre" writes every
  expense with that name right now (e.g. "Mercadona" → Supermercado). Future
  expenses with a known name get the category as a suggestion. Predefined
  categories, custom categories, and keyword-based suggestions you can confirm in
  bulk.
- **Insights tab:** spending by category, by month and by who paid, with period and
  category filters, monthly average and median, month-over-month and
  year-over-year comparisons, and the biggest expenses.

Spending totals count only real expenses. Settle-ups between members never count,
and income entries (refunds) are left out, with a visible count.

## How it works

```
Browser (React SPA)  ──►  /api/tricount?token=…  ──►  api.tricount.bunq.com
  exclusions and other       Vercel function             (unofficial API)
  device data in             reads and category-only
  localStorage               writes
```

- **Why a proxy:** Tricount's API sends no CORS headers and expects the Android
  app's User-Agent, so a browser can't call it directly. One small serverless
  function reads one tricount (`GET`) and, since Phase 02.1, writes one expense's
  category (`POST`).
- **Write route:** `POST /api/tricount` changes only `category` and
  `category_custom` of an existing expense of an allowlisted tricount. It accepts
  no other path, method or field, answers 405 to anything but GET and POST, and
  refuses cross-site requests before any upstream call.
- **Locked down:** the proxy only serves tricount tokens listed in an allowlist
  (`TRICOUNT_ALLOWED_TOKENS`) and writes nothing to Tricount except expense
  categories.
- **Credentials stay server-side:** they're created once by a local registration
  script and stored as Vercel environment variables. They never reach the browser
  or the repo.
- **No database:** each expense's category lives in Tricount itself. Your browser's
  localStorage, keyed by tricount, keeps only device data (exclusions, and the
  legacy local rules until their one-time push to Tricount).

## Planned stack

Vite + React + TypeScript, Tailwind, Recharts, Zustand, Zod and Vitest, deployed
on Vercel. Details are in [`.planning/research/STACK.md`](.planning/research/STACK.md).

## Roadmap

| Phase | Delivers | Status |
|-------|----------|--------|
| 1. Live Tricount Expenses | Registration script, read-only proxy, live expense list that matches Tricount to the cent | In progress |
| 2. Categorize Expenses | Predefined and custom categories, tagging by name with exceptions, suggestions | Done |
| 02.1 Sync tags to Tricount | Categories written back to Tricount through the proxy, so both partners and the Tricount app share them | In progress |
| 3. Spending Insights | Charts by category, month and payer, with filters, averages and trends | Not started |

Full planning docs (requirements, research, roadmap) live in [`.planning/`](.planning/).
The project is planned and built with [GSD Core](https://github.com/open-gsd/gsd-core).

## Setup

Requires Node 26 (`.nvmrc`; native `Temporal` is needed on the server). The committed `.npmrc` pins the public npm registry.

```bash
npm install
npm run hooks:install   # once per clone: every commit runs the staged-files gate (blocks .private/, .env*, credential and capture files)
```

## Registration (one time)

The app talks to Tricount with its own registered installation, created once by a
local script. Credentials never go through the repo or any chat.

1. Production: `npm run register` writes `.private/tricount-creds.env`
   (`TRICOUNT_APP_ID`, `TRICOUNT_DEVICE_TOKEN`).
2. Development, a separate installation so dev and prod never share a device token:
   `npm run register -- --out .private/tricount-creds.dev.env`, then add one line to
   that file with your sharing link's token: `TRICOUNT_ALLOWED_TOKENS=<token>`.

Registration is one-way: the installation UUID registers only once, and the script
refuses to overwrite an existing file. Open the files in your editor, not in a
terminal or chat, and keep the device token in a password manager. If the device
token is lost, register a new installation and update Vercel.

`.private/` is git-ignored. Never commit it.

## Environment variables

Set in Vercel (Project, Settings, Environment Variables) for Production and Preview.
Existing deployments keep their old values, so **any change needs a redeploy**.
Never give these a `VITE_` prefix: Vite would put them in the public browser bundle.

| Variable | Type | Notes |
|----------|------|-------|
| `TRICOUNT_APP_ID` | Secret | From `.private/tricount-creds.env` |
| `TRICOUNT_DEVICE_TOKEN` | Secret | From `.private/tricount-creds.env` |
| `TRICOUNT_ALLOWED_TOKENS` | Secret | Comma-separated tricount tokens the proxy serves. Share tokens act as bearer secrets, so this is a Secret |
| `TRICOUNT_USER_AGENT` | Config, optional | Leave unset to use the code default. Set only to fix a 422 (see below) |

## Local development

```bash
npm run dev                  # serves .private/snapshot.json, or the synthetic fixture if it does not exist
TRICOUNT_LIVE=1 npm run dev  # runs the real proxy handler with the dev installation (.private/tricount-creds.dev.env)
```

## Fixing a 422 (stale User-Agent)

Tricount rejects clients that look outdated. The app then shows a message that
Tricount rejected the app version and keeps the last data it had. No code change is
needed:

1. In Vercel, set `TRICOUNT_USER_AGENT` (type Config) to
   `com.bunq.tricount.android:RELEASE:<app version>:<build>:ANDROID:<android version>:C`,
   using the current Tricount Android app version.
2. Redeploy Production. Environment edits reach the function only through a new
   deployment.
3. Run `npm run smoke`; it should pass with 200.

## Write spike (Phase 02.1)

The category write was measured against a throwaway tricount before anything was
built on it. To repeat it:

1. Create a throwaway tricount whose name contains `SPIKE` (never the real one).
2. Put its code in `.private/spike.env` as `TRICOUNT_SPIKE_TOKEN=<token>`.
3. With the dev installation, run `npm run spike:write -- --step shape`, then
   `npm run spike:write -- --step rate`.

The raw results go to the git-ignored `.private/spike-summary.json`; only the
aggregates are recorded in
`.planning/phases/02.1-sync-tags-to-tricount/02.1-SPIKE.md`.

## Adding a tricount

Append its token to `TRICOUNT_ALLOWED_TOKENS` (comma-separated) and redeploy.

## Checks

- `npm run smoke`: runs the lock-down matrix against the deployed app: the read
  cases (405, 400, 400, 403, and 200 twice) plus the write gate cases added in plan
  02.1-05. No case ever sends a valid write. It reads the token from the dev
  credentials file and never prints it.
- `npm run check:bundle`: builds, then scans `dist/` for upstream markers and for any
  credential or allowlisted token value. It needs both credential files.

## Credits and disclaimer

The Tricount API calls are based on the reverse-engineered documentation in
[elrandar/tricount-api](https://github.com/elrandar/tricount-api).

This is an unofficial personal project. It is not affiliated with or endorsed by
Tricount or bunq, and the API it relies on may change without notice.
