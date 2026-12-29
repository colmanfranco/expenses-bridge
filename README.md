# Expenses Bridge

A small web app to understand the spending in a shared [Tricount](https://tricount.com).
Paste the tricount's sharing link and the app loads the expenses live, lets you
categorize them, and shows where the money goes.

The UI is in Spanish. It's built for a two-person tricount (household expenses).

> **Status:** in planning. No application code yet. See [Roadmap](#roadmap).

## What it does

- **Live data:** paste a link like `https://tricount.com/tABC123…` (or just the
  token) and the expenses load straight from Tricount. No manual export.
- **Expenses tab:** every expense with date, amount and who paid. You can tag an
  expense name once (e.g. "Mercadona" → Supermercado) and it applies to every
  expense with that name, including future ones, with per-expense exceptions.
  Predefined categories, custom categories, and keyword-based suggestions you can
  confirm in bulk.
- **Insights tab:** spending by category, by month and by who paid, with period and
  category filters, monthly average and median, month-over-month and
  year-over-year comparisons, and the biggest expenses.

Spending totals count only real expenses. Settle-ups between members never count,
and income entries (refunds) are left out, with a visible count.

## How it works

```
Browser (React SPA)  ──►  /api/tricount?token=…  ──►  api.tricount.bunq.com
  categories & tags          Vercel function             (unofficial API)
  in localStorage            read-only proxy
```

- **Why a proxy:** Tricount's API sends no CORS headers and expects the Android
  app's User-Agent, so a browser can't call it directly. One small serverless
  function forwards a single read-only request.
- **Locked down:** the proxy only serves tricount tokens listed in an allowlist
  (`TRICOUNT_ALLOWED_TOKENS`) and never writes to Tricount.
- **Credentials stay server-side:** they're created once by a local registration
  script and stored as Vercel environment variables. They never reach the browser
  or the repo.
- **No database:** categories and assignments live in your browser's localStorage,
  keyed by tricount. You can export your tags to a JSON file and import them on
  another device.

## Planned stack

Vite + React + TypeScript, Tailwind, Recharts, Zustand, Zod and Vitest, deployed
on Vercel. Details are in [`.planning/research/STACK.md`](.planning/research/STACK.md).

## Roadmap

| Phase | Delivers | Status |
|-------|----------|--------|
| 1. Live Tricount Expenses | Registration script, read-only proxy, live expense list that matches Tricount to the cent | Planning |
| 2. Categorize Expenses | Predefined and custom categories, tagging by name with exceptions, suggestions, tag export/import | Not started |
| 3. Spending Insights | Charts by category, month and payer, with filters, averages and trends | Not started |

Full planning docs (requirements, research, roadmap) live in [`.planning/`](.planning/).
The project is planned and built with [GSD Core](https://github.com/open-gsd/gsd-core).

## Setup

Setup instructions (registration script, environment variables, local development)
will be added as Phase 1 is built.

## Credits and disclaimer

The Tricount API calls are based on the reverse-engineered documentation in
[elrandar/tricount-api](https://github.com/elrandar/tricount-api).

This is an unofficial personal project. It is not affiliated with or endorsed by
Tricount or bunq, and the API it relies on may change without notice.
