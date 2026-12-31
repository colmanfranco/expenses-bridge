---
phase: 03-spending-insights
plan: 10
subsystem: ui
tags: [react, resumen, recharts, month-sheet, legend, drill-down, vitest, tdd]

requires:
  - phase: 03-spending-insights
    provides: "03-08: MonthlyCard on chartParts; 03-09: monthDrill and the page's drill wiring"
provides:
  - "MonthSheet: bottom sheet with a month's total, count, category rows (share and amount), stepper and 'Ver gastos'"
  - "MonthlyCard: per-month transparent hit rects (usePlotArea), month select, hover tooltip (MonthTooltip), legend chips and the hidden-categories note"
  - "chartParts.sentence shared by the card and the sheet"
affects: [03-11]

actuals:
  tokens: 52000
  basis: touched
  tasks: 3
  commits: 5
plan_head_before: 198619ceb4f9b16bed5956a391468ff7fb8c11bc
plan_head_after: 96388a7466dcbaf92cd00ab6faaa01f22a15a720
commits: 5

tech-stack:
  added: []
  patterns:
    - "Month taps are hit-tested by one transparent rect per month inside the plot area, each closing over its own month key; the chart-level click index is never read"
    - "Hidden legend categories are card state (a Set of ids); bars skip them but keep index-based data keys, so colors never re-key"
    - "The select is the keyboard and screen-reader path to the same sheet as a column tap"

key-files:
  created:
    - src/features/insights/MonthSheet.tsx
    - src/features/insights/MonthSheet.dom.test.tsx
  modified:
    - src/features/insights/MonthlyCard.tsx
    - src/features/insights/MonthlyCard.dom.test.tsx
    - src/features/insights/InsightsPage.tsx
    - src/features/insights/chartParts.tsx
    - src/features/shell/Shell.dom.test.tsx
    - src/i18n/es.ts

key-decisions:
  - "'Ver gastos' is labelled with monthLabel (month and year), since a tricount can span years; the plan said {month}"
  - "The tooltip and the sheet show the month's full total, not the visible-bars total, so hiding a legend chip never changes a figure (D-08)"
  - "The legend is a fieldset with aria-label (Biome's useSemanticElements rejects div role=group); chip labels cut at 16 code points plus an ellipsis"

requirements-completed: [INS-01, INS-09]

coverage:
  - id: D1
    description: "A column tap opens the month sheet with that month's total, expense count and one row per category with share and amount, largest first; the rows are not interactive"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "src/features/insights/MonthSheet.dom.test.tsx (opens the month sheet from a column tap, with total, count and one row per category)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The 'Desglose de un mes' select lists the months newest first and opens the chosen month's sheet, for keyboard and screen-reader users"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "src/features/insights/MonthSheet.dom.test.tsx (opens the chosen month from the select; lists the months newest first in the select)"
        status: pass
    human_judgment: false
  - id: D3
    description: "'Ver gastos' closes the sheet and opens Gastos 'Todos' for the month, narrowed to the applied range and category"
    requirement: INS-09
    verification:
      - kind: unit
        ref: "src/features/insights/MonthSheet.dom.test.tsx (closes the sheet and opens Gastos for the month inside the applied range and category)"
        status: pass
    human_judgment: false
  - id: D4
    description: "The sheet's arrows step through the axis without closing and disable at both ends; a running or cut month shows its sentence; an empty month shows 'Sin gastos este mes.' with 'Ver gastos' disabled"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "src/features/insights/MonthSheet.dom.test.tsx (steps through the months without closing and disables the ends; names a running month and a month the Desde bound cuts; says there is no spending in an empty month and disables Ver gastos)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The hover tooltip reads «mes · importe» plus « · en curso» for the running month, with a gray-100 cursor band and no animation"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "src/features/insights/MonthSheet.dom.test.tsx (month tooltip content: reads «mes · importe» and adds en curso; renders nothing when inactive or for an unknown month)"
        status: pass
    human_judgment: true
    rationale: "The content component is tested directly; Recharts' pointer-driven showing, the cursor band and the placement need a real pointer (03-11)."
  - id: D6
    description: "Legend chips toggle a category in the monthly bars only (aria-pressed, segments removed, colors of the others kept); stats, the category list and the month sheet do not change; the note shows 1 categoría oculta / n categorías ocultas with Mostrar todas, which restores every chip"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "src/features/insights/MonthlyCard.dom.test.tsx (legend chips: lists one pressed chip per category; hides a category from the bars only; counts two hidden categories and Mostrar todas; keeps the colors of the shown categories)"
        status: pass
    human_judgment: false
  - id: D7
    description: "A chip label over 16 characters is cut with an ellipsis and keeps the full name in aria-label"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "src/features/insights/MonthlyCard.dom.test.tsx (cuts a label longer than 16 characters and keeps the full name in aria-label)"
        status: pass
    human_judgment: false
  - id: D8
    description: "On a phone with the real tricount (about 28 months) the hit rects pick the nearest column, ticks do not overlap, the legend wraps, and the sheet traps focus, closes on Escape and the backdrop and anchors to the bottom on iPhone Safari"
    requirement: INS-01
    verification: []
    human_judgment: true
    rationale: "jsdom has no layout or touch; tap accuracy, tick thinning, legend wrapping and native dialog behavior on iOS are the human check collected in 03-11."

duration: 20min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 10: Month sheet and legend toggles Summary

**Interactive monthly chart: per-month transparent hit rects and a month select open a bottom sheet with the month's breakdown, stepper and 'Ver gastos' (drilling into Gastos with the applied range and category), plus a hover tooltip and legend chips that hide categories from the bars only**

## Performance

- **Duration:** about 20 min
- **Completed:** 2026-12-31
- **Tasks:** 3 (5 commits: tracer, TDD red and green for Task 2, TDD red and green for Task 3)
- **Files modified:** 8 (2 created, 6 modified)

## Accomplishments
- `MonthHits` (local to `MonthlyCard`) draws one `fill-transparent` rect per month over the plot area from `usePlotArea()`; each rect closes over its own month, so no chart-level click index is read (RESEARCH Pitfall 1). No `onClick` sits on the `BarChart`.
- `MonthSheet` (new): month title (with « (en curso)» for a running month), total and count between 44px Mes anterior / Mes siguiente chevrons, the incomplete-month sentence, category rows (12px swatch, truncated label, share, amount; Sin categoría hatched), and a footer 'Ver gastos' disabled for an empty month. `InsightsPage` turns it into `onDrill(monthDrill(filters, month))`.
- `MonthlyCard`: header select 'Desglose de un mes' (months newest first), `Tooltip` with `MonthTooltip` content, and a `fieldset` legend with one `aria-pressed` chip per category in stack order, label cut at 16 characters, and a «{n} categoría(s) oculta(s) · Mostrar todas» button.
- No `useEffect` or `useLayoutEffect` was added (grep over `src/features/insights` returns none), so there is nothing to justify under the CLAUDE.md React rule. New state is `useState` for the open month and the hidden set.

## Task Commits

1. **Task 1: Tracer, month tap opens the sheet and Ver gastos drills** - `6ebe2ac` (feat)
2. **Task 2 RED: failing stepper, notes, empty month and tooltip tests** - `ab6cd0c` (test)
3. **Task 2 GREEN: stepper, notes, empty month, tooltip** - `a9322fe` (feat)
4. **Task 3 RED: failing legend tests** - `12fcc52` (test)
5. **Task 3 GREEN: legend chips and the hidden note** - `96388a7` (feat)

**Plan metadata:** committed in the docs(03-10) commit that follows this file.

## Files Created/Modified
- `src/features/insights/MonthSheet.tsx` - month breakdown sheet (new)
- `src/features/insights/MonthSheet.dom.test.tsx` - 11 DOM tests: tap, select, drill, stepper, notes, empty month, tooltip content (new)
- `src/features/insights/MonthlyCard.tsx` - hit overlay, select, tooltip, legend, hidden note, sheet
- `src/features/insights/MonthlyCard.dom.test.tsx` - 5 legend tests
- `src/features/insights/InsightsPage.tsx` - `onMonthDrill`
- `src/features/insights/chartParts.tsx` - `sentence` moved here from `MonthlyCard`
- `src/features/shell/Shell.dom.test.tsx` - category row helper scoped to its card
- `src/i18n/es.ts` - month sheet, tooltip and legend strings

## Decisions Made
- 'Ver gastos' aria-label uses month and year («Ver gastos de noviembre 2026»), not the bare month name.
- Tooltip and sheet figures come from the full month buckets, so hiding chips never alters them (D-08).
- Legend container is a `fieldset` (Biome `useSemanticElements`), with `min-w-0 border-0 p-0` like the other fieldsets in the app.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Existing Shell drill-down tests matched the new legend chips**
- **Found during:** Task 3
- **Issue:** a chip's `aria-label` is the category's full name, so `getByRole('button', { name: /^Comida y bebida/ })` and `/^Compras/` in `Shell.dom.test.tsx` found two buttons (the category row and the chip). The plan requires existing tests to keep passing.
- **Fix:** the test helper `categoryRow` is scoped to the «Gasto por categoría» card, and the one inline `/^Compras/` query uses it.
- **Files modified:** `src/features/shell/Shell.dom.test.tsx`
- **Commit:** `96388a7`

**2. [Rule 1 - Test assumption] A month before Desde reads as cut, not full**
- **Found during:** Task 2
- **Issue:** the draft test expected October to carry no sentence under Desde 2026-11-15, but `monthStatus` marks any month a bound touches as `cut` (existing domain behavior, D-14).
- **Fix:** the "full month has no sentence" assertion moved to the unfiltered stepper test.
- **Files modified:** `src/features/insights/MonthSheet.dom.test.tsx`
- **Commit:** `ab6cd0c`

**Total deviations:** 2 auto-fixed (test-side). **Impact:** none on production behavior.

## Issues Encountered
None. Full suite: 58 files, 1193 tests pass; typecheck and Biome clean.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-15: each hit rect carries its own month key in its click handler, the sheet title names the month, and the stepper corrects a near miss. T-03-16: chip labels are text nodes and `aria-label` strings, truncation is string slicing by code point, and chip colors come from `data-cat` with a `PaletteId`. No package installed (T-03-SC).

## TDD Gate Compliance
Task 2 and Task 3 followed RED then GREEN: `ab6cd0c` then `a9322fe`, `12fcc52` then `96388a7`. The tracer (Task 1) was built with its test in one commit; its verify (tests, typecheck, lint) was re-run green before expansion.

## Next Phase Readiness
- 03-11 collects the human checks: tap accuracy and tick thinning at 375px with the real tricount, legend wrapping, hover tooltip and cursor band, and the sheet's focus, Escape and backdrop behavior on iPhone Safari.

## Self-Check: PASSED

- Files exist: `MonthSheet.tsx`, `MonthSheet.dom.test.tsx`, this SUMMARY.
- Commits 6ebe2ac, ab6cd0c, a9322fe, 12fcc52 and 96388a7 are ancestors of HEAD; `git rev-list --count` from the plan base is 5.
- Task acceptance greps pass; the effect-hook guard returns no match; full vitest, typecheck and lint exit 0.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
