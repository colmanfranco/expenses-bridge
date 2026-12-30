# Phase 1: Live Tricount Expenses - Context

**Gathered:** 2026-12-29
**Status:** Ready for planning

<domain>
## Phase Boundary

The walking skeleton: on the deployed Vercel app, the user pastes the Tricount sharing link (or bare token) and sees the tricount's expenses loaded live, with totals matching Tricount to the cent. Includes the one-time local registration script, the read-only allowlisted proxy (`GET /api/tricount?token=`), a live spike against the real tricount, the normalized data model, and a sortable expense list (EXP-03). Requirements: DATA-01..10, EXP-03.

Not in this phase: categories, the category column/pill and category filters (Phase 2), search/filters (EXP-02, Phase 2), insights/charts and per-expense exclusion (Phase 3).

</domain>

<decisions>
## Implementation Decisions

### First visit and remembering the tricount
- **D-01:** First visit (no remembered tricount) shows a single centered paste box: app name, one line of explanation, a field "Pega el enlace de tu Tricount" and a "Cargar" button. Nothing else.
- **D-02:** After a successful load, the header shows the tricount title, both members' display names, total spent and entry count.
- **D-03:** A small "Cambiar" link in the header returns to the paste box. Switching keeps any saved data/tags stored under the previous token (storage stays keyed by token).
- **D-04:** A malformed link or a token not on the allowlist gets an explicit Spanish message saying the tricount is not authorized and to add it to `TRICOUNT_ALLOWED_TOKENS` in Vercel and redeploy (user prefers helpful over hiding the allowlist).

### Loading, refresh and errors
- **D-05:** Opening the app with a remembered tricount shows the last saved expenses instantly, fetches fresh data in the background, and updates quietly when it arrives (stale-while-revalidate). The snapshot cache is disposable and separate from user tag data.
- **D-06:** Header holds a small "↻ Actualizar" button next to "Actualizado hace X".
- **D-07:** When a fetch fails and saved data exists, a yellow banner appears above the list stating the reason and the age of the data shown ("No se pudo actualizar: … Mostrando datos de hace 2 h."); the list stays usable. With no saved data, the same message appears in place of the list.
- **D-08:** Error messages are plain Spanish plus a concrete fix hint, e.g. 422 → "Tricount ha rechazado la versión de la app. Hay que actualizar TRICOUNT_USER_AGENT en Vercel y volver a desplegar."; 429 → wait-and-retry-later wording; never auto-retry a 429.
- **D-22:** (User decision 2026-12-30, gap G-01-8.) Every failure state offers a way back to the initial paste box, with one exception. On a browser without native Temporal, if the temporal-polyfill download fails, the screen offers only "Recargar". The paste box itself needs Temporal, so no route back to it can exist until the polyfill loads, and a "Volver al inicio" button would land on the same screen. Implemented by plan 01-09. (Superseded by D-23.)
- **D-23:** (User decision 2026-12-30, supersedes D-22.) The browser must provide native Temporal (Chrome 144+, Firefox 139+, Safari/iOS 27.3+). `temporal-polyfill` is removed (with its `temporal-spec` and `temporal-utils`), which also closes threat T-01-SC of plan 01-07. A browser without native Temporal sees a fixed Spanish "update your browser" screen with no button. Implemented by quick task 261230-j2e.
- **D-24:** (User decision 2026-12-30, fixes 01-REVIEW-GAPS WR-01.) After a render crash, "Volver al inicio" clears the remembered token, deletes that token's stored snapshot and clears the in-memory query cache, so the next paste of the same link fetches fresh data instead of re-rendering the data that crashed. Other tricounts' snapshots are kept; "Cambiar" (D-03) still keeps every snapshot. Implemented by quick task 261230-j68.

### Expense list
- **D-09:** Phone-first layout: compact rows that work on a phone and scale up on a laptop.
- **D-10:** Expenses grouped under month headers showing the month and that month's spending total (e.g. "diciembre 2026 · 1.234,50 €"), newest first, all ~900 entries loaded (no pagination). Sorting by amount drops the month headers into one flat list (EXP-03: sort by date or amount).
- **D-11:** Income and settle-up (BALANCE) entries are shown in the list but greyed out with an "Ingreso" / "Liquidación" badge, so the list still matches Tricount; they never count toward totals.
- **D-12:** Each row: name (bold) with amount right-aligned; date and "pagó X" small underneath. Leave room for a category pill to be added in Phase 2.

### Setup, deploy and local data
- **D-13:** The executor writes the one-time registration script (e.g. `npm run register`); the user runs it themselves (`! npm run register`). It writes credentials to a git-ignored file and never prints them into the chat; the user adds them to Vercel env vars. Credentials never pass through the Claude session. The plan must include a `checkpoint:human-action` for this step. — **Reversibility:** one-way — since 2026-12-19 an installation UUID can be registered only once; losing the device token means re-registering a new installation.
- **D-14:** The repo is public (github.com/colmanfranco/expenses-bridge). Credentials files, `.env*`, and the real-data fixture must be git-ignored before they are created; verify nothing sensitive is staged before each commit.
- **D-15:** Deploy via Vercel's GitHub integration: pushes to `main` deploy to production, PRs get preview URLs. The user connects the repo in Vercel (human action).
- **D-16:** Use the default `*.vercel.app` URL (e.g. expenses-bridge.vercel.app); no custom domain.
- **D-17:** The spike saves a redacted copy of the real tricount response as a git-ignored fixture. Local development reads that fixture by default; an env switch enables live proxy calls with separate dev credentials (dev and prod never share a device token).
- **D-18:** The entry-count and "matches Tricount" counting policy (which rows count: expenses only vs. all visible rows) is decided during execution at the plan 01-07 checkpoint (the counting-policy checkpoint, numbered 01-05 before plan 01-01 was split into three plans), by comparing candidate totals and counts with the Tricount app on real data. The chosen policy is then recorded in the plan SUMMARY.
- **D-19:** `TRICOUNT_ALLOWED_TOKENS` is stored as a Vercel env var of type **Secret** (share tokens act as bearer secrets).
- **D-20:** The `/api/tricount` function runs in Vercel region `cdg1` (Paris).
- **D-21:** Keep both refresh rate-limit guards: the "Actualizar" button is disabled for 30 s after each press, and the proxy caches each token's snapshot for 30 s with in-flight request de-duplication. Both exist to avoid Tricount 429s.

### Claude's Discretion
- Visual style (colors, typography, dark mode details) within a clean, phone-first look; may borrow from the "Pagos y gastos" artifact's palette.
- Exact Spanish copy beyond the strings fixed above.
- Loading skeleton/spinner style for the first load with no cache.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project scope and decisions
- `.planning/PROJECT.md` — constraints (proxy-only backend, allowlist, localStorage, es-ES, Vercel) and key decisions
- `.planning/REQUIREMENTS.md` — DATA-01..10, EXP-03 wording for this phase
- `.planning/ROADMAP.md` §Phase 1 — goal, success criteria, spike notes

### Research
- `.planning/research/SUMMARY.md` — synthesized recommendations and resolved conflicts (route shape `GET /api/tricount?token=`, env vars = app UUID + device token, `private` cache header)
- `.planning/research/STACK.md` — versions (Vite 8, React 19, TS, Zustand, Zod, Recharts, Vitest, Biome), live-verified auth facts, Vercel function setup
- `.planning/research/ARCHITECTURE.md` — proxy contract, session caching, normalization table (entry → Expense), localStorage key schema, pure domain layer, spike checklist
- `.planning/research/PITFALLS.md` — 422/429 handling, once-only registration, data correctness (types, statuses, cents, dates), security of the proxy

### Upstream API
- https://github.com/elrandar/tricount-api/blob/main/API.md — reverse-engineered Tricount HTTP API (auth, `GET /v1/user/{id}/registry?public_identifier_token=`, data structures)
- https://github.com/elrandar/tricount-api — Python client source (`src/`) as reference for which calls read a tricount

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None — greenfield repo (only `.planning/` and `.claude/CLAUDE.md` exist).

### Established Patterns
- None yet; Phase 1 establishes them (domain layer free of React/DOM/fetch, integer-cent money, date-string bucketing, versioned localStorage via a storage port).

### Integration Points
- Vercel project linked to the GitHub repo; `api/tricount.ts` serverless function alongside the Vite app.
- Reference UI/behavior: the user's "Pagos y gastos" artifact (Gastos tab) — https://claude.ai/artifact/Xt42G8ZeGtuM9HQV8XdetZ (private to the user; its palette and Spanish wording can inspire the look).

</code_context>

<specifics>
## Specific Ideas

- Copy strings fixed in discussion: "Pega el enlace de tu Tricount", "Cargar", "Cambiar", "↻ Actualizar", "Actualizado hace X", "N ingresos excluidos", badges "Ingreso" / "Liquidación".
- Month header format: "diciembre 2026 · 1.234,50 €" (es-ES).
- The tricount has two members, mostly 50/50 splits, EUR, ~900 entries since Sept 2024 — spike should confirm the entry count against the Tricount app.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 01-live-tricount-expenses*
*Context gathered: 2026-12-29*
