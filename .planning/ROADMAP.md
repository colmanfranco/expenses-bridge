# Roadmap: Expenses Bridge

## Overview

Three vertical slices, each usable on its own from the deployed Vercel app. Phase 1 is the walking skeleton through the riskiest path. A one-time local registration script and a live spike against the real tricount settle the upstream unknowns (entry count, pagination, entry types and statuses, date format, payload size). Then a locked-down, read-only proxy and a Spanish single-page app let you paste the link and see live expenses whose totals match Tricount. Phase 2 categorizes those expenses: tag by name with per-expense exceptions, keyword suggestions you can confirm in bulk, custom categories, versioned localStorage and a tags export/import file. Phase 3 turns the categorized expenses into insights: spending by category, by month and by who paid, with period and category filters, average and median, month-over-month and year-over-year changes, top lists, drill-down to the expense list (per-expense exclusion was deferred by user decision, D-01).

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Live Tricount Expenses** - Paste the link on the deployed app and see live expenses, with totals matching Tricount, through a locked-down read-only proxy (completed 2026-12-30)
- [x] **Phase 2: Categorize Expenses** - Tag expenses by name with exceptions, keyword suggestions, custom categories, persistent tags and a tags export/import file (completed 2026-12-31)
- [x] **Phase 02.1: Sync tags to Tricount** (completed 2026-12-31)
- [x] **Phase 3: Spending Insights** - Charts by category, month and who paid, with filters, averages, trends and drill-down (completed 2027-01-01)
- [ ] **Phase 03.1: Insights refinements**
- [ ] **Phase 4: Edit Expenses**

## Phase Details

### Phase 1: Live Tricount Expenses
**Goal:** As a member of our shared tricount, I want to paste the tricount link into the deployed app and see our expenses loaded live, so that I never export JSON by hand again and the totals I see match Tricount.
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: DATA-01, DATA-02, DATA-03, DATA-04, DATA-05, DATA-06, DATA-07, DATA-08, DATA-09, DATA-10, EXP-03
**Success Criteria** (what must be TRUE):
  1. User opens the deployed Vercel app, pastes the sharing link (`https://tricount.com/t…`) or bare token, and sees the tricount's expenses loaded live with date, name, amount and who paid, sortable by date or amount; on the next visit the app remembers the tricount without asking again.
  2. The spending total shown equals the Tricount app's total to the cent: settle-ups never count, income entries are left out with a visible "N ingresos excluidos" count, and the number of entries matches what Tricount shows (nothing truncated).
  3. User can press refresh and sees when data was last updated; when Tricount rejects the client (422), rate-limits (429) or is down, a clear Spanish message appears and the last loaded expenses stay on screen.
  4. A token that is not on the server allowlist is rejected without reaching Tricount, and no Tricount credential (app UUID, device token, session token) appears in the browser bundle, any network response or localStorage.
  5. After the function sits idle (cold start) the app still loads data using only the server env credentials produced by the one-time local registration script, and a 422 caused by a stale User-Agent is fixed by changing one env var and redeploying, with no code change.
**Notes**: Starts with the one-time local registration script and a live spike against the real tricount: entry count versus the Tricount app, `type_transaction` and `status` distribution (including whether deleted entries appear), pagination or truncation, date format and timezone, and payload size against the 4.5 MB response cap. The spike captures a redacted, git-ignored fixture so later UI work never spends the upstream rate limit.
**Plans**: 9/9 plans complete

Plans:
**Wave 1**
- [x] 01-01-PLAN.md — Walking skeleton scaffold: package-legitimacy gate, Vite/React/TypeScript toolchain, Vitest projects, Biome, public-registry lockfile, function region cdg1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-02-PLAN.md — Walking skeleton tracer: paste box, allowlisted read-only proxy and stubbed upstream to title and entry count

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-03-PLAN.md — Local dev fixture API (live mode opt-in) and lock-down tests for the proxy gate, projection, deployed entry and token parser

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 01-04-PLAN.md — Registration and capture scripts, session handling, status mapping and snapshot cache, smoke and bundle-secret checks
- [x] 01-06-PLAN.md — Remembered tricount, cached last snapshot, refresh with cooldown, Spanish stale/error banner and header

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 01-05-PLAN.md — User registers and deploys to Vercel, live spike against the real tricount, deployed smoke tracer, 01-SPIKE.md and README runbook

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 01-07-PLAN.md — Counting-policy decision against the Tricount app, cent-exact ledger, month-grouped list sortable by date or amount, excluded counts

**Wave 7** *(gap closure G-01-8; blocked on Wave 6 completion)*
- [x] 01-08-PLAN.md — Gap G-01-8: Cambiar on the remembered-tricount error screen, remembered token validated on load, browser storage that never throws
- [x] 01-09-PLAN.md — Gap G-01-8: Spanish reload screen when the Temporal polyfill fails, top-level error boundary back to the paste box
**UI hint**: yes

### Phase 2: Categorize Expenses
**Goal:** As a member of our shared tricount, I want to tag expense names with predefined or custom categories, override single expenses and confirm keyword suggestions in bulk, so that every expense, including future ones, lands in the right category without retagging.
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: EXP-01, EXP-02, EXP-04, CAT-01, CAT-02, CAT-03, CAT-04, CAT-05, CAT-06, CAT-07, CAT-08, STOR-01, STOR-02
**Success Criteria** (what must be TRUE):
  1. Every expense in the list shows its category (one of the 10 predefined, a custom one, or "Sin categoría") with keyword suggestions visibly marked as unconfirmed and income/transfer entries badged, and user can search by name and filter by category (including "Sin categoría"), payer and period.
  2. In the group-by-name view (sorted by total, untagged first) user tags a name like "Merca" once and every expense with that name, including ones added to Tricount later, shows that category after a refresh; pending suggestions can be confirmed in bulk.
  3. When changing one expense's category the app asks "solo este / todos con este nombre"; choosing "solo este" creates an exception that wins over the name rule, a name rule always wins over a keyword suggestion, and an entry categorized in Tricount keeps that category (shown locked, "desde Tricount").
  4. User can create and rename a custom category with a color and use it like a predefined one; deleting it shows how many expenses use it and moves them to a chosen category (default "Sin categoría"), while predefined categories offer no delete.
  5. Tags survive a page reload and a refresh from Tricount, and user can export them to a JSON file and import that file on the partner's device to get the same categories and assignments.
**Notes**: Tune the keyword suggestion table against the real distinct-name list from the Phase 1 fixture.
**Plans**: 14/14 plans complete

Plans:
**Wave 1**
- [x] 02-01-PLAN.md — Tracer contract: Tricount category and custom text travel through the proxy snapshot into every ledger row

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-02-PLAN.md — Categorization resolver: name key, category catalog, tags reducers, Tricount > exception > rule > none precedence (SHOPPING/INSURANCE/OTHER unmapped)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-03-PLAN.md — Persisted 'eb:tags' store and a category pill on every expense row (exception dot, locked "desde Tricount", SETTLED taggable)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 02-04-PLAN.md — Tag a name from its row through the bottom sheet, with the explicit "Sin categoría" chip
- [x] 02-05-PLAN.md — Stored tags validated per tricount, broken entries backed up, v1 fixture and migrate step

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 02-06-PLAN.md — "Solo este | Todos" scope toggle: per-expense exceptions from the row's sheet
- [x] 02-07-PLAN.md — Keyword suggestions as dashed pills and pending names (table tuned locally, brand and generic words only)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 02-08-PLAN.md — Suggestion strip and review sheet to confirm suggestions in bulk

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 02-09-PLAN.md — Search and category/payer/period filters with a summary line

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 02-10-PLAN.md — Group-by-name view: undecided names first, inline expansion, tag whole names

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 02-11-PLAN.md — Create a custom category from the tagging sheet and assign it in one step

**Wave 10** *(blocked on Wave 9 completion)*
- [x] 02-12-PLAN.md — Categorías screen from the header: usage per category, create, predefined not deletable

**Wave 11** *(blocked on Wave 10 completion)*
- [x] 02-13-PLAN.md — Rename, recolor and delete custom categories with a move target

**Wave 12** *(blocked on Wave 11 completion)*
- [x] 02-14-PLAN.md — Tags export/import JSON file with validation and replace confirmation, end-of-phase iPhone Safari check
**UI hint**: yes

### Phase 02.1: Sync tags to Tricount (INSERTED)

**Goal:** Write each expense's category back to Tricount (category / category_custom) so tags are identical on every device and in the Tricount app. Custom categories go to Tricount as each tagged expense's custom category text (Tricount has no separate category list). Reverses the read-only proxy decision; starts with a spike against a throwaway tricount.
**Requirements**: SYNC-01, SYNC-02, SYNC-03, SYNC-04, SYNC-05, SYNC-06, SYNC-07, CAT-02, CAT-04, CAT-07, CAT-08, STOR-01, DATA-02
**Depends on:** Phase 2
**Plans:** 19/19 plans complete

Plans:
- [x] 02.1-19-PLAN.md
- [x] 02.1-18-PLAN.md

**Wave 1**
- [x] 02.1-01-PLAN.md — Spike tooling: upstream PUT and join helpers, entry index, safety-gated `npm run spike:write` (shape and rate steps)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02.1-02-PLAN.md — Run the spike on a throwaway tricount, record 02.1-SPIKE.md, user ruling (bulk / join / single-only / abandon)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02.1-03-PLAN.md — Proxy POST category-write route with every gate (method, origin, body, schema, allowlist, entry index, lockout)
- [x] 02.1-04-PLAN.md — SYNC-01..07 and revised requirements, roadmap, PROJECT, CLAUDE.md, STACK, Phase 2 threat supersede, README runbook
- [x] 02.1-16-PLAN.md — Paced bulk runner and write set by name (pure, test-first)
- [x] 02.1-17-PLAN.md — Production join, only on the go-bulk-join ruling (user-run script; retired otherwise)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 02.1-05-PLAN.md — Dev API write route (fixture and live) and smoke write cases
- [x] 02.1-06-PLAN.md — Client write layer: inverse category mapping, write client, in-memory Tricount test harness

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 02.1-15-PLAN.md — "Solo este" optimistic write with per-expense rollback and Spanish alert

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 02.1-07-PLAN.md — "Todos" bulk writes: progress sheet, pause, cancel and retry over the paced runner

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 02.1-08-PLAN.md — One-time push of local rules and exceptions with preview; legacy tags cleared after a clean run

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 02.1-09-PLAN.md — Resolver switch: stored Tricount category first, history suggestion, keyword, none; pending count

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 02.1-10-PLAN.md — Bulk confirm of suggestions writes to Tricount; stored categories editable (lock removed)

**Wave 10** *(blocked on Wave 9 completion)*
- [x] 02.1-11-PLAN.md — Custom categories derived from Tricount text; color from the label

**Wave 11** *(blocked on Wave 10 completion)*
- [x] 02.1-12-PLAN.md — Recolor removed: name-only category form, color from the label

**Wave 12** *(blocked on Wave 11 completion)*
- [x] 02.1-13-PLAN.md — Categorías rename and delete rewrite the expenses in Tricount after showing the count

**Wave 13** *(blocked on Wave 12 completion)*
- [x] 02.1-14-PLAN.md — Legacy rule and exception writers removed; backup keys on the shared hash; phase gate and end-of-phase checks

### Phase 3: Spending Insights
**Goal:** As a member of our shared tricount, I want to see our spending by category, by month and by who paid, with filters, averages and trends, so that I understand where our money goes and how it changes over time.
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: INS-01, INS-02, INS-03, INS-04, INS-05, INS-06, INS-07, INS-08, INS-09, INS-10
**Note:** The device-only exclusions question is answered: Phase 3 has no exclusions (D-01, EXP-05 deferred).
**Success Criteria** (what must be TRUE):
  1. User opens the Insights tab and sees monthly spending as stacked bars by category (empty months shown as zero, categories hideable from the legend), spending by category as ranked bars with totals and share, and spending by who paid ("Pagado por"), with all three adding up to the same total.
  2. User can narrow every chart with a start and end date (calendar pickers; either may be left empty) and a category filter, and sees the monthly average (full months only) next to the median, the month-over-month change for the latest full month, and a year-over-year comparison of the same months.
  3. User sees the top expense names and the biggest single expenses for the current filters, and clicking a category or month opens the Expenses tab filtered to the matching expenses.
  4. Removed 2026-12-31 by user decision (D-01): nothing is hidden from a chart; outliers show in the Gastos más grandes and Meses con más gasto lists.
  5. Every amount and date reads in es-ES format (for example "12.345,50 €"), the whole UI is in Spanish, and the charts are readable in both light and dark mode.
**Plans**: 11/11 plans complete

Plans:
**Wave 1**
- [x] 03-01-PLAN.md — Tracer: Recharts install, Gastos | Resumen shell, "Gasto por mes" stacked bars from a pure insights module (zero-filled months, month status, fade, Sin categoría hatch)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-02-PLAN.md — Stats row: monthly average over full months, median, month-over-month and year-over-year deltas; es-ES axis formats on the monthly chart
- [x] 03-03-PLAN.md — Dark theme layer and token migration of the shell, sheet, header, paste box, error, progress and category screens

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 03-04-PLAN.md — Resumen date and category filters (draft + Aplicar), «Mostrando:» line, empty states, FilterBar on shared date fields
- [x] 03-05-PLAN.md — Token migration of the Gastos list components (pill, tagging sheet, suggestions, month grid, review sheet, push preview)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 03-06-PLAN.md — Gasto por categoría card with drill-down into Gastos, filter-aware Gastos summary that receives focus

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 03-07-PLAN.md — Ranked category rows with amount, share, bar and accessible name

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 03-08-PLAN.md — Pagado por card (split bar, payer rows, per-month grouped chart) and the three-views equality check, including the real-data reconcile

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 03-09-PLAN.md — Meses con más gasto, Nombres con más gasto and Gastos más grandes cards with drill-down rows

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 03-10-PLAN.md — Month tap and select, month breakdown sheet with stepper and 'Ver gastos', tooltip, legend chips that hide categories

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 03-11-PLAN.md — Review flow host and Resumen suggestion note, EXP-05 deferral bookkeeping, end-of-phase gate and human checks
**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 2.1 → 3 → 3.1 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Live Tricount Expenses | 9/9 | Complete    | 2026-12-30 |
| 2. Categorize Expenses | 14/14 | Complete    | 2026-12-31 |
| 2.1. Sync tags to Tricount | 19/19 | Complete    | 2026-12-31 |
| 3. Spending Insights | 11/11 | Complete    | 2027-01-01 |
| 3.1. Insights refinements | 7/7 | In Progress | - |
| 4. Edit Expenses | 0/0 | Not started | - |

### Phase 03.1: Insights refinements (INSERTED)

**Goal:** As a member of our shared tricount, I want cleaner filters and simpler, mobile-friendly Resumen charts, so that I can read our spending at a glance and compare years.
**Source:** User feedback after Phase 03 UAT (2027-01-01), screenshots in the conversation.
**Scope (from the user, to refine in /gsd-discuss-phase 03.1):**
  1. Gastos filters: same style as the Resumen filters; drop the "Categoría" and "Período" labels (boxes are self-explanatory); open them in a dialog/popover so they don't push the list down.
  2. Resumen filters: drop the "Categoría" label.
  3. New amount filter: a two-handle range slider whose min/max numbers update while dragging; Aplicar shows expenses within the range.
  4. "Gasto por mes": remove category stacking, colors and legend; replace "Elegir mes" with a year selector showing one year (current by default); horizontal bars (months on the Y axis) for mobile; optionally pick a second year for a YoY comparison (grouped bars, two colors). Tapping a month keeps the month sheet but shows a pie chart of that month's categories (category colors); hover/tap a slice shows amount and percentage.
  5. "Pagado por": different colors instead of white/hatch; the split bar on top becomes a pie; the per-month chart uses the same orientation as 4.
  6. Resumen filters move into an icon-only filter button next to the Total tile, like the filter button in Gastos.
  Candidate: the icon-only light/dark toggle from backlog 999.1.
**Requirements**: EXP-02, INS-01, INS-03, INS-04, INS-10 (revised)
**Depends on:** Phase 03
**Plans:** 7/7 plans executed

Plans:
**Wave 1**
- [x] 03.1-01-PLAN.md — Gastos filters in the shared bottom sheet; amount-range ladder and model in the domain (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03.1-02-PLAN.md — Two-handle amount slider in Gastos, amount in the summary, EXP-02 amended (wave 2)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 03.1-03-PLAN.md — Resumen filter button next to the Total tile, shared sheet with amount, drill carries the amount, INS-04 amended (wave 3)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 03.1-04-PLAN.md — Gasto por mes as a horizontal year chart with year stepper and compare year, INS-01 amended (wave 4)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 03.1-05-PLAN.md — Category pie with tap readout in the month sheet (wave 5)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 03.1-06-PLAN.md — Pagado por in two payer colours: pie with legend and horizontal monthly chart, INS-03 amended (wave 6)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 03.1-07-PLAN.md — Sistema / Claro / Oscuro theme button, UI-SPEC revision, INS-10, backlog 999.1 closed, end-of-phase gate (wave 7)

### Phase 4: Edit Expenses

**Goal:** As a member of our shared tricount, I want to edit an expense's title, amount and date from the app, so that I can fix mistakes without opening Tricount.
**Notes:** Starts with a spike against a throwaway tricount, never the real one: the update request shape, how allocations (the split) must be rewritten when the amount changes, and the rate limit. Widens the proxy write path beyond category-only, which revisits D-15 / SYNC-07 and the "Writing anything to Tricount except expense categories" Out of Scope entry. The allowlist gate stays, with a field-level whitelist (title, amount, date, category).
**Requirements**: TBD
**Depends on:** Phase 3
**Plans:** 0 plans

Plans:
- [ ] TBD (run /gsd-plan-phase 4 to break down)

## Backlog

### Phase 999.1: Follow-up — Phase 03 deferred UAT follow-up: Test 3 (BACKLOG)

**Goal:** Resolve the UAT checkpoint deferred during Phase 03 verification
**Source phase:** 03
**Deferred at:** 2027-01-01 during /gsd-verify-work 03 session completion
**Follow-ups:**
- [x] Test 3: pass, the only issue is that I would like a button to toggle to dark or light mode (button with an icon only) (deferred 2027-01-01) (closed by Phase 03.1, D-22)
