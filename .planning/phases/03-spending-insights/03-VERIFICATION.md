---
phase: 03-spending-insights
verified: 2026-12-31T23:05:00Z
status: human_needed
score: 4/4 must-haves verified
covered_files:
  - ".planning/REQUIREMENTS.md"
  - ".planning/phases/03-spending-insights/03-01-PLAN.md"
  - ".planning/phases/03-spending-insights/03-01-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-02-PLAN.md"
  - ".planning/phases/03-spending-insights/03-02-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-03-PLAN.md"
  - ".planning/phases/03-spending-insights/03-03-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-04-PLAN.md"
  - ".planning/phases/03-spending-insights/03-04-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-05-PLAN.md"
  - ".planning/phases/03-spending-insights/03-05-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-06-PLAN.md"
  - ".planning/phases/03-spending-insights/03-06-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-07-PLAN.md"
  - ".planning/phases/03-spending-insights/03-07-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-08-PLAN.md"
  - ".planning/phases/03-spending-insights/03-08-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-09-PLAN.md"
  - ".planning/phases/03-spending-insights/03-09-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-10-PLAN.md"
  - ".planning/phases/03-spending-insights/03-10-SUMMARY.md"
  - ".planning/phases/03-spending-insights/03-11-PLAN.md"
  - ".planning/phases/03-spending-insights/03-11-SUMMARY.md"
  - "src/domain/insights.ts"
  - "src/features/insights/CategoryList.tsx"
  - "src/features/insights/FilterBlock.tsx"
  - "src/features/insights/InsightsPage.tsx"
  - "src/features/insights/MonthSheet.tsx"
  - "src/features/insights/MonthlyCard.tsx"
  - "src/features/insights/PayerCard.tsx"
  - "src/features/insights/StatsRow.tsx"
  - "src/features/insights/TopLists.tsx"
  - "src/features/shell/Shell.tsx"
  - "src/index.css"
covered_digest: "v5:sha256:bad13b99dbce448988e1693d1e8a1cf333543bd9e36018408b8b2911e9a0f902"
behavior_unverified: 0
overrides_applied: 0
human_verification:
  - test: "iPhone Safari at 375px with the real tricount: tap several month columns (including near misses on narrow columns), use the month sheet arrows, open the month sheet and the review sheet, try Escape, backdrop tap and the close button; hover tooltip and legend wrapping; about 28 months of columns"
    expected: "Ticks never overlap and the Y axis fits '10.000 €'; a tap opens the nearest month and the arrows fix a near miss in one tap; both sheets keep focus inside, close on Escape/backdrop/close button, return focus to the opener and sit at the bottom of the screen"
    why_human: "Touch hit-testing, real layout and focus return cannot be exercised in jsdom (no layout engine)"
  - test: "Overflow at 360px and 375px: scroll Gastos and Resumen end to end with the real tricount; look at the Total tile (24px) and the two-column stat tiles"
    expected: "Nothing outside a chart scrolls horizontally; long amounts wrap inside the tiles; long custom category labels and name rows truncate well; hover and pressed fills are visible"
    why_human: "jsdom has no layout; the DOM tests only assert the wrapping classes"
  - test: "Dark mode and control states: switch the OS between light and dark with the app open; visit Gastos (Por mes and Todos), Resumen, every sheet, and Categorías"
    expected: "Scheme follows live with no reload; text and chart marks legible; hatch pattern, payer chart, 0.45 fade of running/cut months, pills and dashed suggestion outlines visible; native date pickers and selects follow the scheme; no white surface remains in dark"
    why_human: "Visual contrast and rendering (ROADMAP criterion 5 'readable in both light and dark mode') cannot be judged programmatically"
  - test: "Screen reader (VoiceOver or similar): 'Cambios sin aplicar' live announcement, summary line receiving focus after a drill-down, labels of the category shares and bars"
    expected: "Announcements and labels read naturally in Spanish; focus lands on the Gastos summary after a drill-down"
    why_human: "Assistive-technology output cannot be asserted in jsdom"
  - test: "With unconfirmed suggestions present, read the Resumen suggestion note at 360px in light and dark, and confirm from the note"
    expected: "Reads naturally, wraps without pushing the chevron, hover/pressed/focus states visible; confirming from the note feels the same as from Gastos"
    why_human: "Visual and interaction feel"
---

# Phase 3: Spending Insights Verification Report

**Phase Goal:** As a member of our shared tricount, I want to see our spending by category, by month and by who paid, with filters, averages and trends, so that I understand where our money goes and how it changes over time.
**Verified:** 2026-12-31T23:05:00Z
**Status:** human_needed
**Re-verification:** No, initial verification

## Goal Achievement

The Resumen tab exists, is wired into the app, and every card is derived from one counted-row set. All programmatic checks pass; the remaining items are visual and device checks that the plans themselves marked `human_judgment: true`. No FAILED truth, no stub, no unwired artifact.

Gate results re-run by the verifier at HEAD (not taken from SUMMARY): `npx vitest run` 59 files / 1196 tests passed; `npm run typecheck` clean; `npm run lint` (Biome) 151 files clean; `npm run build` OK (single 861 kB chunk, expected per D-19). The two `*.real.test.ts` suites (real-tricount reconcile) ran and passed, not skipped.

### Observable Truths (ROADMAP success criteria; criterion 4 was removed by user decision D-01)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Resumen shows monthly stacked bars by category (empty months zero, categories hideable from the legend), ranked category bars with total and share, and "Pagado por", all adding up to the same total | VERIFIED | `MonthlyCard.tsx` builds one `<Bar stackId="m">` per category over zero-filled axis from `buildMonths` (insights.ts:61-120, loops every calendar month); legend chips are `aria-pressed` toggles that add/remove categories in `hidden` (MonthlyCard.tsx:251-295); `CategoryList.tsx` ranks by `categoryTotals` with amount, `formatShare` and bar; `PayerCard.tsx` shows split bar, payer rows with share and per-month grouped chart. All three read the same `countedRows` set (InsightsPage.tsx:80-87). Equality tests: `tests/domain/insights.test.ts` "reconcile (D-08)" lines 190-246 (monthly, category and payer sums equal Total across filter cases), `PayerCard.dom.test.tsx:87`, and `insights.real.test.ts` / `reconcile.real.test.ts` passed against the real snapshot |
| 2 | Start/end date pickers (either may be empty) and category filter narrow every chart; monthly average (full months only) next to median, month-over-month for latest full month, year-over-year | VERIFIED | `FilterBlock.tsx` (draft + Aplicar, native date inputs through shared `DateRangeFields`, category select); `Shell.tsx:20-23,73-85` owns draft/applied and `InsightsPage` reads only applied; `monthStats` filters `status === 'full'` (insights.ts:292-310), `monthOverMonth` (:314-333), `yearOverYear` (:342-405) with reasons for unavailable; `StatsRow.tsx` renders the five tiles with `formatDelta` and per-tile "—" reasons |
| 3 | Top expense names and biggest single expenses for current filters; clicking a category or month opens Expenses tab filtered to the matching expenses | VERIFIED | `topNames`, `biggestExpenses`, `topMonths` consumed by `TopLists.tsx` cards (InsightsPage.tsx:179-188); drill builders `categoryDrill` / `monthDrill` / `nameDrill` (insights.ts) feed `Shell.drill` which sets tab to gastos, view 'all' and overwrites Gastos filters (Shell.tsx:35-40); MonthlyCard month sheet "Ver gastos" and month select route through `onMonthDrill`. Shell DOM tests 124-260 cover drill overwrite, draft ignored, summary line, focus, no request/no write |
| 5 | Every amount and date reads es-ES ("12.345,50 €"), UI in Spanish, charts readable in light and dark | VERIFIED (programmatic part); visual part routed to human | `formatEur` uses `Intl.NumberFormat('es-ES', EUR, useGrouping:'always')` over exact decimal string (format.ts:21-31); month names/dates via es-ES Temporal; copy in `src/i18n/es.ts`; `index.css:125-217` sets `color-scheme: light dark` and a `prefers-color-scheme: dark` block with a dark `--cat-chart` palette; marks use `fill-(--cat-chart)` / tokens. Actual legibility in dark mode is a human check (see below) |

**Score:** 4/4 truths verified (0 present, behavior-unverified)

### Plan must_haves spot-checks (not only ROADMAP)

| Must-have | Status | Evidence |
|-----------|--------|----------|
| Resumen makes no network request or write (03-01 prohibition, test tier) | VERIFIED | `Shell.dom.test.tsx:77` "makes no proxy call and no write when Resumen is opened and closed again"; `InsightsPage` only reads `useCategorized` |
| Selected tab, draft and applied filters are not persisted (03-04 prohibition, test tier) | VERIFIED | Shell holds them in plain `useState`; no store write in Shell/InsightsPage; FilterBlock tests assert no new localStorage key |
| Drill-down carries applied filters, never the draft; focus via callback ref, no effect hook | VERIFIED | `InsightsPage` passes `filters` (applied) to `categoryDrill`/`monthDrill`/`nameDrill`; `Shell.focusSummary` is a `useRef` one-shot |
| No deltas colored or worded as good/bad (03-02 prohibition) | VERIFIED | `StatsRow` Tile uses fixed `text-gray-900`; no arrows/green/red |
| Recharts in the main bundle, no code-splitting (D-19) | VERIFIED | Shell statically imports `InsightsPage`; no `lazy(`/`import(` in src; build produces one chunk |
| Chart data keys are indexes, not user text (T-03-01 / T-03-12) | VERIFIED | `c${index}` / `p${index}` dataKeys in MonthlyCard / PayerCard |
| Long amount / stat tiles wrap at 343px (backstop truth) | PRESENT, layout unproven in jsdom | `min-w-0 wrap-break-word` classes asserted by DOM test; routed to human check 2 (abstains per backstop rule) |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/domain/insights.ts` | Pure aggregation, stats, drill builders | VERIFIED | 387 lines, substantive, injected `today`, no clock read; imported by InsightsPage and cards |
| `src/features/shell/Shell.tsx` | Gastos / Resumen tabs, filter and drill state | VERIFIED | Rendered by `src/App.tsx:116` (`<Shell ledger token />`) |
| `src/features/insights/InsightsPage.tsx` | Page root composing cards | VERIFIED | Imports and renders FilterBlock, StatsRow, MonthlyCard, CategoryList, PayerCard, TopMonths/TopNames/Biggest cards, ReviewHost |
| `MonthlyCard.tsx`, `PayerCard.tsx`, `CategoryList.tsx`, `TopLists.tsx`, `StatsRow.tsx`, `FilterBlock.tsx`, `MonthSheet.tsx` | Cards | VERIFIED | All substantive, all used by InsightsPage, each with a `.dom.test.tsx` |
| `src/ui/DateRangeFields.tsx` | Shared Desde/Hasta | VERIFIED | Used by FilterBlock and the Gastos FilterBar |
| `src/index.css` | Dark theme layer and chart palette | VERIFIED | `prefers-color-scheme: dark` block with dark `--cat-chart` values |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| App.tsx | Shell | WIRED | `<Shell ledger={ledger} token={token} />` |
| Shell | InsightsPage / ExpenseList | WIRED | props for draft/applied/onDrill and view/filters/focusSummary |
| InsightsPage | insights.ts builders | WIRED | `buildMonths`, `countedRows`, `categoryTotals`, `payerTotals`, `topNames`, `topMonths`, `biggestExpenses`, `monthStats`, `monthOverMonth`, `yearOverYear` all in `useMemo` |
| Cards | drill callbacks | WIRED | `onPick` / `onMonthDrill` call `onDrill(...Drill(filters, ...))` |
| StatsRow | format.formatDelta | WIRED | |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real Data | Status |
|----------|------|--------|-----------|--------|
| MonthlyCard / CategoryList / PayerCard / TopLists / StatsRow | `rows` | `useCategorized(ledger, token)` over the loaded Phase 1 ledger plus Phase 2 tags | Yes (real-ledger reconcile tests pass) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full suite | `npx vitest run` | 59 files, 1196 tests pass | PASS |
| Real-ledger reconcile | `npx vitest run tests/domain/insights.real.test.ts tests/domain/reconcile.real.test.ts` | 2 files, 5 tests pass (not skipped) | PASS |
| Typecheck / lint / build | `npm run typecheck`, `npm run lint`, `npm run build` | clean / clean / built | PASS |

### Probe Execution

No probes declared by this phase. N/A.

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|----------------|-------------|--------|----------|
| INS-01 | 03-01, 03-10 | Monthly stacked bars, legend toggle, zero months | SATISFIED | MonthlyCard, buildMonths |
| INS-02 | 03-06, 03-07 | Ranked category bars with totals and share | SATISFIED | CategoryList |
| INS-03 | 03-08 | Spending by who paid | SATISFIED | PayerCard, payerTotals |
| INS-04 | 03-04 | Start/end date and category filters | SATISFIED | FilterBlock, DateRangeFields (presets replaced by date range per D-05 / quick 261231-qjx, recorded in REQUIREMENTS.md) |
| INS-05 | 03-02 | Monthly average (full months) and median | SATISFIED | monthStats, StatsRow |
| INS-06 | 03-02 | Month-over-month for latest full month | SATISFIED | monthOverMonth |
| INS-07 | 03-02 | Year-over-year comparison | SATISFIED | yearOverYear |
| INS-08 | 03-09 | Top names and biggest expenses | SATISFIED | topNames, biggestExpenses, TopLists |
| INS-09 | 03-06, 03-09, 03-10 | Click category or month to drill to Expenses | SATISFIED | Shell.drill, *Drill builders |
| INS-10 | 03-01, 03-02, 03-03, 03-05, 03-07 | es-ES formats, Spanish UI, light/dark | SATISFIED (programmatic); dark/visual legibility is human check 3 | format.ts, es.ts, index.css |
| EXP-05 | 03-11 | Per-expense exclusion | DEFERRED, recorded consistently | See below |

**EXP-05 deferral consistency:** REQUIREMENTS.md line 27 keeps the checkbox unchecked, strikes through the requirement text and annotates "Deferred 2026-12-31 by user decision (Phase 3 D-01); revisit once the insights have been used"; the traceability row reads `| EXP-05 | Phase 3 | Deferred (D-01) |` (line 111). ROADMAP.md omits EXP-05 from the Phase 3 `Requirements:` line, removes success criterion 4 ("Removed 2026-12-31 by user decision (D-01)"), carries the Note "Phase 3 has no exclusions (D-01, EXP-05 deferred)" and the goal paragraph says "per-expense exclusion was deferred". STATE.md records the same. No "excluir de los gráficos" UI exists in `src`. 03-11-SUMMARY lists `requirements-deferred: [EXP-05]` and does not mark it complete. Consistent: not an unimplemented requirement.

All 11 phase requirement IDs (INS-01..INS-10, EXP-05) are accounted for in REQUIREMENTS.md; none orphaned.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (none) | - | `TBD`/`FIXME`/`XXX` in src, tests, shared | - | None found |
| (none) | - | `useEffect` / `useLayoutEffect` in non-test `src` | - | None. The project rule is respected: scroll runs in handlers, focus via callback ref, draft sync derived at render |
| (none) | - | Skipped tests | - | Only `describe.skipIf(!snapshot)` on real-data suites, which did run locally |

### Test Quality Audit

| Test File | Linked Req | Active | Skipped | Circular | Assertion Level | Verdict |
|-----------|-----------|--------|---------|----------|-----------------|---------|
| tests/domain/insights.test.ts | INS-01..08 | many | 0 | No (hand-built row fixtures) | Value | OK |
| tests/domain/insights.real.test.ts, reconcile.real.test.ts | INS-01..03 | 5 | 0 (conditional on snapshot; ran) | No (compare against ledger `totalSpentMinor` from the real capture) | Value | OK, but depends on a gitignored snapshot so it will skip on a clean checkout/CI |
| src/features/insights/*.dom.test.tsx, Shell.dom.test.tsx | INS-01..10 | many | 0 | No | Behavioral | OK |

Disabled tests on requirements: 0. Circular patterns: 0. Insufficient assertions: none that matter; layout-dependent claims (overflow, tile wrapping) are only class assertions and are routed to human checks.

### Code Review Findings Considered (advisory, all `open` in 03-REVIEW-DISPOSITION.md)

| ID | Impact on goal | Verifier judgment |
|----|----------------|-------------------|
| WR-01 drill-down count can exceed the tapped figure when no category is applied (income/transfer/not-counted rows listed dimmed; euro total is correct) | Success criterion 3 asks for "the matching expenses"; the list is filtered correctly and the total matches. The "N gastos" count can differ by the number of non-counted rows | WARNING. Not goal-blocking; recommend triage before relying on the count |
| WR-02 a future-dated month is labelled "en curso" and excluded from average/median | Edge case from an upstream data anomaly | WARNING. Not goal-blocking |
| WR-03 `today` frozen at mount (Shell `useState(() => todayIso())`), so month status goes stale in a tab left open past midnight on the 1st | Affects average, median and month-over-month in long-lived tabs; reload fixes | WARNING. Not goal-blocking; fix is a one-liner that keeps the pure domain |
| IN-01..IN-06 | Duplication, comment accuracy, two-payer assumption in a label, refund-row guard | INFO only |

I did not independently re-prove each review finding beyond reading them against the code (`Shell.tsx:19` and `insights.ts:134` match WR-03 and WR-02 as described).

### Human Verification Required

These are the phase's `human_judgment: true` checks, collected in 03-11-SUMMARY "Human Checks". The phase must be deployed (the user's push to main) before checks 1-5 can run against the real tricount.

1. **iPhone Safari, 375px, real tricount (INS-01, INS-09):** tap month columns including near misses; use sheet arrows; open month and review sheets; Escape, backdrop tap, close button; hover tooltip; legend wrapping; ~28 months. **Expected:** no tick overlap, Y axis fits "10.000 €", nearest-month tap, focus trapped and returned, sheets at bottom. **Why human:** touch hit-testing and real layout.
2. **Overflow at 360px and 375px:** scroll Gastos and Resumen end to end. **Expected:** no horizontal scroll outside charts; Total tile and two-column tiles wrap long amounts; truncation reads well. **Why human:** jsdom has no layout (backstop truth from 03-02).
3. **Dark mode and control states (INS-10):** toggle OS scheme live and visit every screen and sheet. **Expected:** legible text and marks, visible hatch, fade, pills; native controls follow the scheme; no white surface. **Why human:** visual.
4. **Screen reader:** "Cambios sin aplicar" announcement, summary focus after drill-down, share/bar labels. **Why human:** assistive tech output.
5. **Suggestion note on Resumen at 360px, light and dark;** confirm from the note. **Why human:** visual and interaction feel.

### Bookkeeping notes for the orchestrator (not goal gaps)

- ROADMAP.md still shows the Phase 3 checkbox unchecked and the progress row "11/11 | In Progress | -"; these should be flipped to Complete when the phase is closed after the human checks.
- Deploying requires the user's push to main (the executor did not push); the human checks depend on it.

### Gaps Summary

No gaps. Code, wiring, data flow and tests satisfy the phase goal and INS-01..INS-10; EXP-05's deferral is recorded consistently. Status is `human_needed` solely because five visual/device/assistive-tech checks cannot be verified programmatically, plus three advisory review warnings (WR-01..WR-03) worth triaging.

---

_Verified: 2026-12-31T23:05:00Z_
_Verifier: Claude (gsd-verifier)_
