---
phase: 03-spending-insights
plan: 06
subsystem: ui
tags: [drill-down, react, resumen, gastos, callback-ref, vitest, tdd]

requires:
  - phase: 03-spending-insights
    provides: "03-01: Shell tab state, useCategorized, categoryTotals, countedRows; 03-04: Shell-owned Resumen { draft, applied }, numericDay, es.periodBetween/periodSince/periodUntil, FilterBar on DateRangeFields; 03-05: control-state recipes"
provides:
  - "categoryDrill(applied, categoryId): the Gastos Filters a category row opens (category + applied period, empty search)"
  - "CategoryList: Gasto por categoría card with one full-width drill button per category"
  - "Gastos { view, filters } lifted into Shell; ExpenseList and FilteredExpenses optionally controlled, uncontrolled fallback unchanged"
  - "Gastos summary parts line (category, period, search joined by ' · ') above the count, with keyboard focus after a drill-down via a callback ref"
affects: [03-07, 03-08, 03-09, 03-11]

actuals:
  tokens: 36000
  basis: touched
  tasks: 2
  commits: 3
plan_head_before: b695998ee222ea63ddf17821741f28a1e94540eb
plan_head_after: a81949d5930016f3617dfe0c75cc0a866979f60d
commits: 3

tech-stack:
  added: []
  patterns:
    - "Optionally controlled component: a prop pair (value, onChange) overrides internal useState when present, so existing callers and tests stay uncontrolled"
    - "One-shot focus request: a useRef flag set in the event handler and consumed by a callback ref on the target node; no effect hook"

key-files:
  created:
    - src/features/insights/CategoryList.tsx
  modified:
    - src/domain/insights.ts
    - src/features/insights/InsightsPage.tsx
    - src/features/shell/Shell.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/features/expenses/FilteredExpenses.tsx
    - src/features/expenses/FilterBar.tsx
    - src/features/shell/Shell.dom.test.tsx
    - src/features/insights/StatsRow.dom.test.tsx
    - src/features/insights/MonthlyCard.dom.test.tsx
    - src/i18n/es.ts

key-decisions:
  - "Drill-down state lives in Shell (gastos { view, filters }) and is passed down as optional controlled props; ExpenseList and FilteredExpenses fall back to their own useState when the props are absent, so the month sheet's FilteredExpenses and every existing test stay uncontrolled"
  - "Focus after a drill-down uses a Shell useRef flag consumed by a callback ref on the summary element; the tab handler clears the flag so an unrendered summary (for example a deleted category) cannot steal focus on a later plain tab switch"
  - "The drill carries the applied filters after the deleted-category fallback (InsightsPage's filters memo), never the draft"

requirements-completed: [INS-09, INS-02]

coverage:
  - id: D1
    description: "Tapping a category row in Resumen switches to Gastos, selects 'Todos' and replaces the Gastos filters with that category plus the Resumen applied Desde/Hasta and an empty search; earlier Gastos filters are overwritten, an unapplied draft is never carried"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/shell/Shell.dom.test.tsx (opens Gastos Todos filtered to the category and the applied dates, overwriting earlier filters and ignoring the draft)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Gastos keeps its own view and applied filters across tab switches within the session; a reload resets them (plain state, nothing persisted)"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/shell/Shell.dom.test.tsx (keeps the Gastos view and filters across a tab switch)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A drill-down makes no upstream request and no write"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/shell/Shell.dom.test.tsx (makes no request and no write on a drill-down, via installTricountApi and renderApp)"
        status: pass
    human_judgment: false
  - id: D4
    description: "The Gastos summary names the applied category, dates and search joined by ' · ' above the real count and Limpiar filtros; a single bound reads desde or hasta; Limpiar filtros clears everything"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/shell/Shell.dom.test.tsx (Gastos summary after a drill-down, 5 cases)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Keyboard focus lands on the Gastos summary after a drill-down through a callback ref, and a plain tab switch does not move it; no effect hook was added"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/shell/Shell.dom.test.tsx (takes focus; does not move focus on a plain tab switch) plus guard ! grep -qE 'use(Layout)?Effect\\(' over FilterBar.tsx and Shell.tsx"
        status: pass
    human_judgment: true
    rationale: "The test pins document.activeElement in jsdom; the focus ring look and the screen-reader announcement of the summary need a real browser and assistive technology (03-11)."
  - id: D6
    description: "Gasto por categoría card lists one 44px drill button per category, largest first, with label, amount and chevron on the theme tokens and control states"
    requirement: INS-02
    verification:
      - kind: unit
        ref: "src/features/shell/Shell.dom.test.tsx (the category buttons drive the three drill tests); typecheck and Biome clean"
        status: pass
    human_judgment: true
    rationale: "Shares and bars are still to come in 03-07; the card's look, truncation of a long custom label and the hover and pressed fills in light and dark need the visual pass (03-11)."

duration: 5min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 6: Category drill-down Summary

**Tapping a category row in the new Gasto por categoría card opens Gastos 'Todos' with that category and the applied Resumen dates; the Gastos view and filters now live in Shell, and the Gastos summary names the applied category, period and search and takes keyboard focus through a callback ref (no effect hook)**

## Performance

- **Duration:** about 5 min
- **Completed:** 2026-12-31
- **Tasks:** 2 (3 commits: tracer, TDD red, TDD green)
- **Files modified:** 11 (1 created, 10 modified)

## Accomplishments
- `categoryDrill(applied, categoryId)` returns a new `Filters` object (empty search, that category, the applied period) that overwrites the Gastos filters and never aliases Resumen state.
- `CategoryList` renders the Gasto por categoría card from `categoryTotals(counted)`, one full-width 44px button per category (label as a text node, `es.uncategorized` for Sin categoría, amount, chevron) with hover, pressed and accent focus states; `InsightsPage` renders it after `MonthlyCard` and drills with the applied filters (after the deleted-category fallback).
- `Shell` owns Gastos `{ view, filters }`; `ExpenseList` and `FilteredExpenses` take optional `view`/`onViewChange`/`filters`/`onFiltersChange` and keep their own `useState` when absent. `ExpenseList` now reads `useCategorized`, removing the copy left by 03-01. `FilteredExpenses` moved to the theme tokens (`bg-surface` month header, control states on Limpiar filtros).
- The Gastos summary is one `tabIndex={-1}` element: a parts line (`Comida y bebida · del 01/11/2026 al 31/12/2026`, plus `búsqueda «…»`) above the existing count and Limpiar filtros. After a drill-down the element receives focus from a callback ref that consumes a one-shot `useRef` flag set by `drill()`.

## Task Commits

1. **Task 1: Tracer, a category row in Resumen opens Gastos Todos filtered to that category and the applied dates** - `0d31ee4` (feat)
2. **Task 2 RED: failing tests for the summary parts line and focus** - `c3a24bd` (test)
3. **Task 2 GREEN: summary names the applied filters and takes focus after a drill-down** - `a81949d` (feat)

**Plan metadata:** committed in the docs(03-06) commits that follow this file.

## Files Created/Modified
- `src/domain/insights.ts` - `categoryDrill`
- `src/features/insights/CategoryList.tsx` - Gasto por categoría card with drill buttons (new)
- `src/features/insights/InsightsPage.tsx` - `onDrill` prop, renders `CategoryList`
- `src/features/shell/Shell.tsx` - Gastos state, `drill`, `focusSummary` ref
- `src/features/expenses/ExpenseList.tsx`, `FilteredExpenses.tsx` - optionally controlled view and filters, `focusSummary` pass-through, `useCategorized`
- `src/features/expenses/FilterBar.tsx` - parts line, focusable summary with callback ref
- `src/i18n/es.ts` - `categoryTitle`, `searchPart`
- `src/features/shell/Shell.dom.test.tsx` - 3 drill tests, 6 summary and focus tests
- `src/features/insights/StatsRow.dom.test.tsx`, `MonthlyCard.dom.test.tsx` - see Deviations

## Decisions Made
- Optional-controlled props with an uncontrolled fallback, as the plan specified (RESEARCH Pattern 2).
- The tab handler clears the focus request, so the one-shot flag cannot survive a drill-down whose summary never rendered.
- No `useEffect` or `useLayoutEffect` was added (`! grep -qE 'use(Layout)?Effect\('` over FilterBar and Shell passes, and the diff shows no added effect), so there is nothing to justify under the CLAUDE.md React rule. Focus is a callback ref on the DOM node, set up from the drill event handler.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Existing InsightsPage test helpers lacked the new required `onDrill` prop**
- **Found during:** Task 1
- **Issue:** `StatsRow.dom.test.tsx` and `MonthlyCard.dom.test.tsx` render `InsightsPage` directly; typecheck failed without `onDrill`.
- **Fix:** their `page()` helpers pass `onDrill={() => {}}`. Not in the plan's `files_modified`.
- **Files modified:** `src/features/insights/StatsRow.dom.test.tsx`, `src/features/insights/MonthlyCard.dom.test.tsx`
- **Commit:** `0d31ee4`

**2. [Rule 1 - Test assumption] StatsRow "no arrow icon" assertion matched the new chevrons**
- **Found during:** Task 1
- **Issue:** `plain ink deltas` asserted no `svg` anywhere on the page to catch delta arrows; the category buttons' `ChevronRightIcon` is a legitimate svg now on the same page.
- **Fix:** the selector became `svg:not(.recharts-surface):not(button svg)`, with a comment; it still fails for an arrow icon in a delta tile.
- **Files modified:** `src/features/insights/StatsRow.dom.test.tsx`
- **Commit:** `0d31ee4`

**Total deviations:** 2 auto-fixed (1 blocking, 1 test assumption). **Impact:** none on scope; both are test-side follow-ons of the new card.

## Issues Encountered
None beyond the deviations. Full suite: 53 files, 1128 tests pass; typecheck and Biome clean.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-09: the drill builds a plain `Filters`; the query stays plain text and the category id comes from the categorized rows; labels are text nodes. T-03-10: the handler only sets local state, and the no-request/no-write test passes. No package installed (T-03-SC).

## Next Phase Readiness
- 03-07 can add shares and bars to `CategoryList` (it already takes `totals`, `custom`, `onPick`); 03-08 and 03-09 can reuse the Shell `drill(filters)` handler and the `focusSummary` one-shot for other drillable cards.
- Visual pass of the card, the summary focus ring and the Gastos state in both color schemes is collected in 03-11.
- Minor duplication: the period wording is built in both `InsightsPage` (`periodText`) and `FilterBar` (`filterParts`); not factored out to keep the diff within the plan's files.

## Self-Check: PASSED

- Files exist: `src/features/insights/CategoryList.tsx`, this SUMMARY, and the modified files.
- Commits 0d31ee4, c3a24bd, a81949d are ancestors of HEAD; `git rev-list --count` from the plan base is 3.
- All task acceptance greps pass; the effect-hook guard returns no match; full vitest, typecheck and lint exit 0.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
