---
quick_id: 261230-osa
phase: quick
plan: 261230-osa
subsystem: expenses-ui
tags: [react, por-mes, month-grid, no-effects]
requires: []
provides:
  - "Por mes | Todos view switch with year navigator, 12 month tiles and month sheet"
  - "dataYears, defaultYear, monthsOfYear, monthName, updatedAt pure helpers"
affects: [src/features/expenses, src/domain, src/i18n]
tech-stack:
  added: []
  patterns: ["derived state over useMemo, no effect hooks", "press-time cooldown instead of a timer"]
key-files:
  created:
    - src/features/expenses/FilteredExpenses.tsx
    - src/features/expenses/MonthGrid.tsx
    - src/features/expenses/MonthGrid.dom.test.tsx
  modified:
    - src/domain/list.ts
    - src/domain/format.ts
    - src/features/expenses/ExpenseList.tsx
    - src/features/expenses/FilterBar.tsx
    - src/features/expenses/Header.tsx
    - src/i18n/es.ts
    - src/ui/icons.tsx
  deleted:
    - src/hooks/useNow.ts
decisions:
  - "A month shows Sin gastos only when it has no rows at all (income/settle-up-only months are tappable with a 0 total)"
  - "Live clock removed: static 'Actualizado a las HH:MM' / 'el D mes, HH:MM' derived at render, cooldown judged at the press"
metrics:
  tests: "547 passed in 34 files (baseline 522 in 33)"
completed: 2026-12-30
status: complete
commits: 4
plan_head_before: d098639a9bde869c647ee144609b550d82fd535a
plan_head_after: 2525fb42f8db0ed544634c340276cd8924ea51c8
---

# Quick 261230-osa: Por mes | Todos view Summary

Expenses screen now opens on a "Por mes" year navigator over 12 month tiles; a tile opens a full-height month sheet with filters (no period), sort and tagging, and "Todos" keeps today's list. The live clock and its effect are gone, so `src` contains no effect hook at all.

## Accomplishments

- Pure helpers `dataYears`, `defaultYear`, `monthsOfYear` (built on `groupByMonth`, so tile totals equal the Todos month headers by construction) and `monthName` (shared with `monthLabel`).
- `FilteredExpenses` extracted from `ExpenseList` (search, filters, sort, list); `FilterBar` gained `showPeriod`.
- `MonthGrid`: year arrows bounded to years with rows (gaps skipped), 3-column tiles of at least 44 px, dimmed non-interactive "Sin gastos" tiles.
- Month sheet rendered as a sibling before the `CategorySheet`, so tagging (Solo este, Todos, Nueva categoría) works on top of it and the sheet stays open.
- Header: `useNow` deleted; the update label is a static time derived from `fetchedAt` (`updatedAt` helper with unit tests); the 30 s refresh cooldown is judged at the press against `lastRefreshAt` (a press inside the window skips `onRefresh` and shows the hint "Espera unos segundos antes de volver a actualizar"); the button is disabled only while fetching.

## Commits

| Task | Commit | Description |
| ---- | ------ | ----------- |
| 1 | 60b3838 | Year and month helpers (feat) |
| 2 | 13fc7f1 | Extract FilteredExpenses, FilterBar showPeriod (refactor) |
| 3 | 2924505 | Por mes view, month sheet, tests switched to Todos (feat) |
| 4 | 2525fb4 | Drop the live clock; static last-update time and press-time cooldown (refactor) |

## Effects

No effect hooks were added, and the existing ones were removed. Kept effects: none. `git grep -nE "\b(useEffect|useLayoutEffect)\(" -- src ':!*.test.*'` prints nothing. The effect-hook removals: the Header cooldown cleanup effect and `useNow` (setInterval).

## Deviations from Plan

**1. [Rule 3 - Blocking] Extra existing tests also needed the Todos switch**
- `src/features/categories/CategoryForm.dom.test.tsx` and one test in `src/App.dom.test.tsx` also render the list and read rows or the sort control; they got the same `renderAll` helper / a click on "Todos" (assertions unchanged).
- In `CategorySheet.dom.test.tsx` one query `radio /^Todos/` collided with the new "Todos" view radio; it is now `/^Todos "/` (same sheet radio, name `Todos "<name>" (N)`).

**2. [User decision, supersedes earlier instruction] Header task widened**
- The coordinator replaced "derive cooldown from the 1 s clock" with removing the live clock completely (see Accomplishments). `formatAge` is kept: `App.tsx` StaleBanner still uses it.

**3. [Rule 1 - Bug] `updatedAt` pads the time by hand**
- `toLocaleString('es-ES', { hour: '2-digit', hourCycle: 'h23' })` returns `0:30` at midnight, so hour and minute are zero-padded from the `ZonedDateTime` fields.

## Known Stubs

None.

## Threat Flags

None.

## Human check pending (end-of-phase)

`npm run dev` at 343 and 375 px: switch under the strip, ‹ 2026 › row, 3-column tiles with a 4-digit total on one line, dimmed Sin gastos tiles, month sheet title and filters, category sheet opening on top of the month sheet.

## Verification

`npm test` 547 passed (34 files), `npm run typecheck`, `npm run lint` and `npm run build` clean.

## Self-Check: PASSED

Files exist (MonthGrid.tsx, FilteredExpenses.tsx, MonthGrid.dom.test.tsx), `useNow.ts` is deleted, and commits 60b3838, 13fc7f1, 2924505 and 2525fb4 are ancestors of HEAD.
