---
phase: 03-spending-insights
plan: 04
subsystem: ui
tags: [filters, react, resumen, date-range, vitest, tdd]

requires:
  - phase: 03-spending-insights
    provides: "03-01: InsightFilters, EMPTY_INSIGHT_FILTERS, countedRows, buildMonths, Shell tab state; 03-02: StatsRow; 03-03: bg-surface, bg-accent, text-on-accent, outline-accent tokens"
provides:
  - "DateRangeFields: one shared Desde/Hasta pair used by Gastos and Resumen"
  - "FilterBlock: always-visible Resumen filter form with draft, Aplicar (button or Enter), Limpiar filtros and the Cambios sin aplicar caption"
  - "Shell-owned { draft, applied } Resumen filter state that survives tab switches and is never persisted"
  - "Applied-filters summary line, no-match and reversed-dates empty copy, deleted-category fallback in InsightsPage"
  - "numericDay: 'YYYY-MM-DD' to 'DD/MM/YYYY'"
affects: [03-05, 03-06, 03-07, 03-11]

actuals:
  tokens: 28000
  basis: touched
  tasks: 3
  commits: 4
plan_head_before: 1e913b46e14eb018e128275a9a3075ccddc53a7e
plan_head_after: 3c0dfee88b098fbda029b4c3a93e2b7903ae802a
commits: 4

tech-stack:
  added: []
  patterns:
    - "Draft/applied filters: the form edits a draft held by the Shell, the page memos read only the applied value; the unknown-category fallback is derived at render, never written back"
    - "A filter form that allows a reversed range sets noValidate, since native min/max would otherwise block submit"

key-files:
  created:
    - src/ui/DateRangeFields.tsx
    - src/features/insights/FilterBlock.tsx
    - src/features/insights/FilterBlock.dom.test.tsx
  modified:
    - src/features/shell/Shell.tsx
    - src/features/insights/InsightsPage.tsx
    - src/features/insights/StatsRow.dom.test.tsx
    - src/features/insights/MonthlyCard.dom.test.tsx
    - src/i18n/es.ts
    - src/domain/format.ts
    - src/features/expenses/FilterBar.tsx
    - src/features/expenses/FilterBar.dom.test.tsx

key-decisions:
  - "The Resumen filter form is noValidate: DateRangeFields sets min/max from each other, and native constraint validation would block Aplicar and Enter for a reversed range, so the dedicated reversed-dates copy could never show"
  - "With no counted spending in the whole tricount InsightsPage keeps its existing nothingToSummarize message and renders no filter block; the filter block, summary line and empty-filter copy apply only when the ledger has spending"
  - "The Limpiar filtros control sits in the filter block footer and, separately, in the empty block, both calling the Shell's onClear that resets draft and applied together"

requirements-completed: [INS-04]

coverage:
  - id: D1
    description: "Resumen has an always-visible filter block (Desde, Hasta, Categoría) that edits a draft; nothing on the page changes until Aplicar (button or Enter) copies it into the applied filters"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/insights/FilterBlock.dom.test.tsx (changes no figure while the draft is edited, and narrows them all on Aplicar; applies on Enter inside the form)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Each tab keeps its own filter values for the session: Resumen's draft and applied filters survive a tab switch, and nothing is persisted (no new localStorage key)"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/insights/FilterBlock.dom.test.tsx (keeps the draft and the applied filters across a tab switch; persists no new localStorage key after Aplicar and a tab switch)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The Mostrando: line always names the applied period and category, never the draft, in a polite live region"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/insights/FilterBlock.dom.test.tsx (the Mostrando: summary line, 4 cases)"
        status: pass
    human_judgment: true
    rationale: "The tests pin the text, classes and aria-live; wrapping of a long custom category name and the screen-reader announcement need a real browser and assistive technology."
  - id: D4
    description: "Cambios sin aplicar shows only while the draft differs from the applied filters; Limpiar filtros appears only when something is set and clears draft and applied at once"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/insights/FilterBlock.dom.test.tsx (Cambios sin aplicar and Limpiar filtros, 2 cases)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Applied filters that match no spending, or a Desde after Hasta, replace the stats and cards with the dedicated empty copy and a Limpiar filtros button; an unapplied draft never triggers either"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/insights/FilterBlock.dom.test.tsx (empty states, 3 cases)"
        status: pass
    human_judgment: false
  - id: D6
    description: "A category deleted while selected reads as all categories in the draft and the applied value, derived at render; a data refresh while drafting keeps the draft, the caption and the applied filters"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/insights/FilterBlock.dom.test.tsx (a category deleted while it is selected; a data refresh while drafting)"
        status: pass
    human_judgment: false
  - id: D7
    description: "Gastos and Resumen share one DateRangeFields, and the Gastos panel uses only the theme tokens and the four-size type scale"
    requirement: INS-04
    verification:
      - kind: unit
        ref: "src/features/expenses/FilterBar.dom.test.tsx (migrated caption and Aplicar class assertions) plus acceptance grep: 0 literal white/black/font-medium/text-xs classes in FilterBar.tsx"
        status: pass
    human_judgment: true
    rationale: "Class assertions and greps pin the migration; the look of the date boxes, hover and pressed fills and the native picker in light and dark is the visual pass collected in 03-11."

duration: 4min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 4: Resumen filters Summary

**Resumen filter block with a draft that only takes effect on Aplicar, state lifted into Shell so it survives tab switches, a «Mostrando:» line, unapplied-changes caption, no-match and reversed-dates empty states, and one shared DateRangeFields that the Gastos panel now also uses on the theme tokens**

## Performance

- **Duration:** about 4 min
- **Completed:** 2026-12-31
- **Tasks:** 3 (4 commits: tracer, TDD red, TDD green, migration)
- **Files modified:** 11 (3 created, 8 modified)

## Accomplishments
- `DateRangeFields` is a controlled Desde/Hasta pair (min/max from each other, caption `text-sm leading-5` inside the 44px box); Gastos and Resumen render it, so the two tabs cannot drift.
- `FilterBlock` edits a draft; `Shell` owns `{ draft, applied }` and passes them down with `onDraft`, `onApply` and `onClear`. `InsightsPage` reads only the applied filters in every memo, so a draft edit changes no figure until Aplicar (button or Enter). Nothing is persisted.
- «Mostrando:» line under the block (always present, gray-900 when any filter is applied, `wrap-break-word`, `aria-live="polite"`), «Cambios sin aplicar» (`role="status"`) in the footer, and a Limpiar filtros button that clears draft and applied at once.
- No-match filters show «Nada que mostrar con estos filtros» with its own Limpiar filtros button in place of the stats and cards; a Desde after Hasta shows the reversed-dates copy. An applied category that no longer exists reads as all categories (select, summary line, figures), derived with `knownCategoryIds`, never written to state.
- A larger ledger arriving while a draft is open keeps the draft, the caption and the applied filters, and the Total follows the new rows under the applied filters.
- `FilterBar` now uses `DateRangeFields`, `bg-surface`, `bg-accent text-on-accent`, `outline-accent`, `font-semibold` labels and `text-sm`; its two stale assertions (caption class, Aplicar classes) were migrated.

## Task Commits

1. **Task 1: Tracer, draft applied with Aplicar narrows stats and chart** - `9695d4c` (feat)
2. **Task 2 RED: failing tests for the summary line, caption, clear, empty states and refresh** - `6cabf57` (test)
3. **Task 2 GREEN: summary line, caption, Limpiar filtros, deleted-category fallback, empty states** - `a0251c3` (feat)
4. **Task 3: Gastos filter panel on shared date fields, tokens and four-size type** - `3c0dfee` (feat)

**Plan metadata:** committed in the docs(03-04) commit that follows this file.

## Files Created/Modified
- `src/ui/DateRangeFields.tsx` - shared Desde/Hasta boxes (owns the box and input classes)
- `src/features/insights/FilterBlock.tsx` - Resumen form: dates, Categoría, caption, Limpiar filtros, Aplicar
- `src/features/insights/FilterBlock.dom.test.tsx` - draft/apply, tab switch, no persistence, summary line, caption, clear, empty states, deleted category, refresh
- `src/features/shell/Shell.tsx` - lifted `{ draft, applied }` state and its three handlers
- `src/features/insights/InsightsPage.tsx` - applied-only memos, known-category fallback, summary line, empty block
- `src/features/insights/StatsRow.dom.test.tsx`, `src/features/insights/MonthlyCard.dom.test.tsx` - page helper passes `draft`, `applied` and no-op handlers instead of `filters`
- `src/i18n/es.ts`, `src/domain/format.ts` - Spanish strings, `numericDay`
- `src/features/expenses/FilterBar.tsx`, `src/features/expenses/FilterBar.dom.test.tsx` - shared fields, tokens, migrated assertions

## Decisions Made
- `FilterBlock` is `noValidate`. See Deviations.
- When the whole tricount has no counted spending, the page keeps its existing `nothingToSummarize` message and shows no filter block, since there is nothing to filter.
- No `useEffect` or `useLayoutEffect` was added anywhere (plan guard `! grep -rE 'use(Layout)?Effect\('` over insights, shell and DateRangeFields passes), so nothing to justify under the CLAUDE.md React rule. The unknown-category fallback is a `useMemo` at render.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Reversed date range could not be applied**
- **Found during:** Task 2 (the reversed-dates test went red after the empty-state code was in place)
- **Issue:** `DateRangeFields` sets `max` on Desde and `min` on Hasta. A form containing an input that violates its own `min` fails native constraint validation, so Aplicar and Enter did nothing for a Desde after Hasta and the dedicated copy was unreachable. The plan says a reversed range must not be blocked in the draft.
- **Fix:** `noValidate` on the `FilterBlock` form, with a comment saying why.
- **Files modified:** `src/features/insights/FilterBlock.tsx`
- **Verification:** `FilterBlock.dom.test.tsx` "shows the reversed-dates copy once a Desde after Hasta is applied" passes.
- **Commit:** `a0251c3`

**2. [Rule 3 - Blocking] Existing InsightsPage test helpers used the removed `filters` prop**
- **Found during:** Task 1
- **Issue:** `StatsRow.dom.test.tsx` and `MonthlyCard.dom.test.tsx` render `InsightsPage` with `filters`, which the plan replaces by `draft`/`applied`; typecheck failed.
- **Fix:** their `page()` helpers pass `draft={filters}`, `applied={filters}` and no-op handlers. Not listed in the plan's `files_modified`.
- **Files modified:** `src/features/insights/StatsRow.dom.test.tsx`, `src/features/insights/MonthlyCard.dom.test.tsx`
- **Commit:** `9695d4c` (onClear added in `a0251c3`)

**Total deviations:** 2 auto-fixed (1 bug, 1 blocking).
**Impact:** none on scope; the first is a correctness fix required by the plan's own truth about reversed ranges.

## Issues Encountered
None beyond the deviations. Full suite: 53 files, 1119 tests pass; typecheck and Biome clean.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-06 (bounds compared as text, reversed range matches nothing, own copy) and T-03-07 (unknown category falls back to no filter at render) are both covered by tests in `FilterBlock.dom.test.tsx`; no package was installed (T-03-SC).

## Next Phase Readiness
- 03-05 onward can read `applied` from the same `InsightsPage` props; drill-down carriers should use the applied filters (UI-SPEC "Filters mean applied filters").
- The visual pass of the new filter block and the migrated Gastos panel in both color schemes is collected in 03-11.

## Self-Check: PASSED

- Files exist: `src/ui/DateRangeFields.tsx`, `src/features/insights/FilterBlock.tsx`, `src/features/insights/FilterBlock.dom.test.tsx`; this SUMMARY.
- Commits 9695d4c, 6cabf57, a0251c3, 3c0dfee are ancestors of HEAD; `git rev-list --count` from the plan base is 4.
- All task acceptance greps pass; the effect-hook guard returns no match.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
