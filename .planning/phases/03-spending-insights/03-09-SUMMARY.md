---
phase: 03-spending-insights
plan: 09
subsystem: ui
tags: [react, resumen, top-lists, drill-down, ver-mas, vitest, tdd]

requires:
  - phase: 03-spending-insights
    provides: "03-01/03-02: countedRows, buildMonths, monthStats; 03-06: Shell drill(filters) and the Gastos summary; 03-08: PayerCard and chart parts"
provides:
  - "biggestExpenses(counted, limit): amount descending, ties newest first then id ascending"
  - "topNames(counted, limit): rows grouped by nameKey, labelled by displayLabel, with count and total"
  - "topMonths(months, averageMinor, limit): full months only, with the gap from the average"
  - "nameDrill(applied, label) and monthDrill(applied, month): the Gastos Filters a row tap opens"
  - "TopLists.tsx: TopMonthsCard, TopNamesCard, BiggestCard on one private TopList with Ver más / Ver menos"
affects: [03-10, 03-11]

actuals:
  tokens: 38000
  basis: touched
  tasks: 3
  commits: 5
plan_head_before: 6e404f7024f1d4091d9ebb80ddcaad1b2b6a55cb
plan_head_after: 3a1b98e1c9ec413209ae29587a582ef04cf420ed
commits: 5

tech-stack:
  added: []
  patterns:
    - "One private TopList renders title, ranked drill buttons and the Ver más toggle; each card supplies only its row lines, so the three lists share the same recipe"
    - "Expanded state is plain useState inside TopList; rows arrive already capped at ten"

key-files:
  created:
    - src/features/insights/TopLists.tsx
    - src/features/insights/TopLists.dom.test.tsx
  modified:
    - src/domain/insights.ts
    - src/features/insights/InsightsPage.tsx
    - src/i18n/es.ts
    - tests/domain/insights.test.ts

key-decisions:
  - "Top months with equal totals are ordered newest first; top names with equal totals by nameKey ascending (code-unit order), as the plan's discretion note says"
  - "Row drills pass the applied filters after the deleted-category fallback (the page's `filters`), never the draft, like categoryDrill"
  - "A month a Desde or Hasta cuts is not full, so it never ranks; monthDrill's narrowing to the applied range is therefore pinned in the domain tests, and the DOM test checks a range that covers the month"

requirements-completed: [INS-08, INS-09]

coverage:
  - id: D1
    description: "Gastos más grandes lists the applied filters' biggest expenses by amount, ties newest first, five rows with Ver más up to ten and Ver menos to collapse; each row shows date, payer and a read-only category pill"
    requirement: INS-08
    verification:
      - kind: unit
        ref: "src/features/insights/TopLists.dom.test.tsx (Gastos más grandes: five rows in amount order; date, payer and read-only pill); tests/domain/insights.test.ts (biggestExpenses)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Nombres con más gasto groups spellings by nameKey (Café, cafe and CAFE are one row labelled with the common spelling; Café ☕ is separate) and shows count and total"
    requirement: INS-08
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts (topNames); src/features/insights/TopLists.dom.test.tsx (groups spellings of one name)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Meses con más gasto ranks the full months with the gap from the monthly average (sobre, bajo, igual) and never lists a running or cut month; with no full month it shows 'Aún no hay un mes completo en este rango.'"
    requirement: INS-08
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts (topMonths); src/features/insights/TopLists.dom.test.tsx (Meses con más gasto: ranks, empty copy)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Five rows or fewer show no Ver más; six or more show it and reveal at most ten"
    requirement: INS-08
    verification:
      - kind: unit
        ref: "src/features/insights/TopLists.dom.test.tsx (shows no Ver más with five rows and one with six, never more than ten)"
        status: pass
    human_judgment: false
  - id: D5
    description: "A name or biggest-expense row opens Gastos with that name searched plus the applied category and dates (a substring match can list more rows than the row count); a month row opens Gastos for that month with the applied category"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/insights/TopLists.dom.test.tsx (opens Gastos with the name searched; opens Gastos for the month; opens Gastos searched by the label); tests/domain/insights.test.ts (monthDrill, nameDrill)"
        status: pass
    human_judgment: false
  - id: D6
    description: "The three cards render in D-07 order after Pagado por, and rows truncate their labels with shrink-0 figures so nothing scrolls sideways at 360px"
    requirement: INS-08
    verification:
      - kind: unit
        ref: "src/features/insights/TopLists.dom.test.tsx (card order, D-07)"
        status: pass
    human_judgment: true
    rationale: "Card order is asserted in jsdom; the truncation, hover and pressed fills and the 360px layout in light and dark need the visual pass (03-11)."

duration: 4min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 9: Top lists Summary

**Meses con más gasto, Nombres con más gasto and Gastos más grandes cards on one shared TopList with Ver más up to ten, each row drilling into Gastos by month or by name with the applied filters, backed by pure `biggestExpenses`, `topNames`, `topMonths`, `monthDrill` and `nameDrill`**

## Performance

- **Duration:** about 4 min
- **Completed:** 2026-12-31
- **Tasks:** 3 (5 commits: tracer, TDD red and green for the domain, TDD red and green for the cards)
- **Files modified:** 6 (2 created, 4 modified)

## Accomplishments
- `biggestExpenses` sorts a copy by amount, then newest `sortKey`, then id; `nameDrill` builds plain-text Gastos filters with the applied category and dates.
- `topNames` groups by `nameKey` and labels with `displayLabel`; `topMonths` ranks only full months with `gapMinor` from the average (null average gives nothing); `monthDrill` returns the month's first and last day narrowed to the applied range by text comparison.
- `TopLists.tsx`: a private `TopList` (five rows, Ver más to ten, Ver menos, no button at five or fewer, optional empty copy) and the three cards. Rows are 44px drill buttons with truncated labels, shrink-0 figures and a chevron; the biggest-expense row carries a read-only `CategoryPill`.
- `InsightsPage` renders Meses, Nombres and Gastos más grandes after Pagado por and wires each row to `onDrill`.

## Task Commits

1. **Task 1: Tracer, Gastos más grandes drills into Gastos by name** - `9e9297d` (feat)
2. **Task 2 RED: failing domain tests** - `d252b92` (test)
3. **Task 2 GREEN: topNames, topMonths, monthDrill** - `30b931e` (feat)
4. **Task 3 RED: failing card tests** - `f8a4993` (test)
5. **Task 3 GREEN: months and names cards** - `3a1b98e` (feat)

**Plan metadata:** committed in the docs(03-09) commit that follows this file.

## Files Created/Modified
- `src/domain/insights.ts` - `biggestExpenses`, `nameDrill`, `topNames`, `topMonths`, `monthDrill`
- `src/features/insights/TopLists.tsx` - the three cards and the private `TopList` (new)
- `src/features/insights/TopLists.dom.test.tsx` - 11 DOM tests through `Shell` (new)
- `src/features/insights/InsightsPage.tsx` - memos and the three cards
- `src/i18n/es.ts` - titles, average-gap sentences, empty copy, Ver más / Ver menos
- `tests/domain/insights.test.ts` - biggest, names, months and drill cases

## Decisions Made
- Ties: top months newest first, top names by `nameKey` ascending (plan discretion).
- The drills take the page's `filters` (applied, after the deleted-category fallback); the plan's `appliedEffective` name does not exist in the code.
- No `useEffect` or `useLayoutEffect` was added (grep over `src` outside tests returns none), so there is nothing to justify under the CLAUDE.md React rule. The only new state is `useState` for the Ver más toggle.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Test assumption] A month drill range test could not narrow a ranked month**
- **Found during:** Task 3
- **Issue:** the draft test applied Hasta 2026-10-20 and expected October to rank, but a month a bound cuts is `cut` and never ranks (D-14), so the UI cannot reach a narrowed month drill.
- **Fix:** the DOM test now applies a range that covers September and October and checks the exact month bounds; the narrowing (Desde mid-month, Hasta before month end, February 29) stays pinned in `tests/domain/insights.test.ts`.
- **Files modified:** `src/features/insights/TopLists.dom.test.tsx`
- **Commit:** `3a1b98e`

**Total deviations:** 1 auto-fixed (test-side). **Impact:** none on production code.

## Issues Encountered
None. Full suite: 57 files, 1179 tests pass; typecheck and Biome clean.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-14: the label goes into `Filters.query` as plain text (tested with `a.*(b`); `filterRows` matches by substring on the normalized name, never a RegExp; names, payer names and labels render as text nodes. No package installed (T-03-SC).

## TDD Gate Compliance
Task 2 and Task 3 followed RED then GREEN: `d252b92` then `30b931e`, `f8a4993` then `3a1b98e`. The tracer (Task 1) was built with its test in one commit.

## Next Phase Readiness
- Look of the top-list rows, the read-only pill, truncation at 360px and the Ver más control in both schemes is collected in 03-11.
- `topMonths` and `monthDrill` are available for any month surface in 03-10.

## Self-Check: PASSED

- Files exist: `TopLists.tsx`, `TopLists.dom.test.tsx`, this SUMMARY.
- Commits 9e9297d, d252b92, 30b931e, f8a4993 and 3a1b98e are ancestors of HEAD; `git rev-list --count` from the plan base is 5.
- Task acceptance greps pass; effect-hook guard returns no match; full vitest, typecheck and lint exit 0.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
