---
phase: 02-categorize-expenses
plan: 09
subsystem: ui
tags: [search, filters, period, summary, segmented-control, tdd]
status: complete

requires:
  - phase: 02-categorize-expenses
    provides: "CategorizedRow, categorizeRows, nameKey, allCategories, SegmentedControl, ExpenseList with SuggestionStrip (plans 02-02 to 02-08)"
provides:
  - "todayIso() in shared/clock.ts: the one new clock read, injected into pure code"
  - "src/domain/filter.ts: Period, Filters, EMPTY_FILTERS, filterRows, activeFilterCount, isFiltering, periodMonths, summarize"
  - "FilterBar: search box, Filtros button and panel (Categoría, Pagó, Período), summary line with Limpiar filtros"
  - "ExpenseList: filters state, visible rows feeding grouping and sorting, no-match empty state, sort toggle as the 'Ordenar por' segmented control"
affects: [02-10 group view, 02-12 header, 03 insights]

actuals:
  tokens: 60000
  basis: touched
  tasks: 2
  commits: 3

plan_head_before: d9b86abcbd99e51a4cf98ccc917383f51d016bf5
plan_head_after: 04483eb55dea203bb0ff3285941d09f0192569bf
commits: 3

tech-stack:
  added: []
  patterns:
    - "Filters are plain useState of the list, never persisted; the visible rows are a useMemo over rows, filters and an injected today"
    - "Period presets are 'YYYY-MM' text bounds from Temporal.PlainDate.from(today); the pure module never reads the clock"
    - "The search query is normalized with nameKey and matched with String#includes, never a RegExp"

key-files:
  created:
    - src/domain/filter.ts
    - src/features/expenses/FilterBar.tsx
    - src/features/expenses/FilterBar.dom.test.tsx
    - tests/domain/filter.test.ts
  modified:
    - shared/clock.ts
    - src/features/expenses/ExpenseList.tsx
    - src/features/expenses/ExpenseList.dom.test.tsx
    - src/i18n/es.ts
    - src/App.dom.test.tsx

key-decisions:
  - "FilterBar keeps one piece of local state (whether the panel is open) and no effect: search and selects are controlled inputs whose onChange calls the parent's setFilters"
  - "The suggestion strip and the pending count keep reading every row, not the filtered ones (D-07)"
  - "Two 'Limpiar filtros' buttons can show at once when nothing matches (summary line and empty state), as the plan specifies; the tests click the last one"

patterns-established:
  - "Injected today: ExpenseList takes an optional today prop and otherwise reads todayIso() once in a lazy useState initializer"

requirements-completed: [EXP-02, EXP-01]

coverage:
  - id: D1
    description: "Typing in 'Buscar por nombre' narrows the list on every keystroke by name, ignoring case and accents, with a clear button inside the box"
    requirement: EXP-02
    verification:
      - kind: unit
        ref: "tests/domain/filter.test.ts#filterRows: search by name (EXP-02) > ignores case and accents"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#search and summary (EXP-02) > narrows the list on every keystroke, summarizes it and restores it with Limpiar filtros"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#search and summary (EXP-02) > clears only the search with the clear button inside the box"
        status: pass
    human_judgment: false
  - id: D2
    description: "Regular-expression characters and markup-like names are handled as plain text: no throw, no element created"
    requirement: EXP-02
    verification:
      - kind: unit
        ref: "tests/domain/filter.test.ts#filterRows: search by name (EXP-02) > matches %j as plain text and never throws"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#search and summary (EXP-02) > renders a name that looks like markup found by search as text"
        status: pass
    human_judgment: false
  - id: D3
    description: "A whitespace-only search keeps every row and shows no summary line"
    requirement: EXP-02
    verification:
      - kind: unit
        ref: "tests/domain/filter.test.ts#filterRows: search by name (EXP-02) > keeps every row for an empty or whitespace-only query and is not filtering"
        status: pass
    human_judgment: false
  - id: D4
    description: "The Filtros panel is collapsed by default, holds Categoría, Pagó and Período selects with the specified options in order, is one column below sm and three from sm, and the button reads 'Filtros (N)'"
    requirement: EXP-02
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#filter panel (EXP-02) > is collapsed by default, opens from the Filtros button and lays out in one column then three"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#filter panel (EXP-02) > lists the category, payer and period options in order"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#filter panel (EXP-02) > filters by payer, counts it on the button, shows the summary and resets with Limpiar filtros"
        status: pass
    human_judgment: false
  - id: D5
    description: "Category filter matches the resolved category whatever its source, 'Sin categoría' matches expense rows resolved to none, and income and settle-up rows never match a category (D-11); payer and period filters use an injected today"
    requirement: EXP-02
    verification:
      - kind: unit
        ref: "tests/domain/filter.test.ts#filterRows: category (EXP-02, D-11)"
        status: pass
      - kind: unit
        ref: "tests/domain/filter.test.ts#filterRows: payer"
        status: pass
      - kind: unit
        ref: "tests/domain/filter.test.ts#filterRows: period with an injected today (2026-12-15)"
        status: pass
      - kind: unit
        ref: "tests/domain/filter.test.ts#periodMonths"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#filter panel (EXP-02) > filters by period and by category"
        status: pass
    human_judgment: false
  - id: D6
    description: "While a search or filter is active a summary line shows the count and an integer-cent total with Limpiar filtros; nothing matching shows 'Nada coincide con tu búsqueda'; the strip keeps counting every row and filters are never persisted"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "tests/domain/filter.test.ts#summarize"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#search and summary (EXP-02) > shows the empty state with a way back when nothing matches"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#search and summary (EXP-02) > keeps the suggestion strip counting every row while searching and never persists the search"
        status: pass
    human_judgment: false
  - id: D7
    description: "The sort toggle is a radio segmented control in a group named 'Ordenar por' and keeps Phase 1 sorting"
    requirement: EXP-01
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#ExpenseList > switches to one flat list by amount with Importe and back with Fecha"
        status: pass
    human_judgment: false
  - id: D8
    description: "At 343px the controls wrap or stack (flex-wrap row, truncating segment labels) and the filter panel is one column below sm; only the class contract is asserted, not a rendered viewport"
    requirement: EXP-02
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/FilterBar.dom.test.tsx#filter panel (EXP-02) > is collapsed by default, opens from the Filtros button and lays out in one column then three"
        status: pass
    human_judgment: true
    rationale: "jsdom does not lay out CSS; the visual wrap at 343px needs a look in a real browser"
---

# Phase 2 Plan 09: Search and filters Summary

**Name search plus category, payer and period filters over the movements list, with a count-and-total summary line, a no-match empty state and an accessible 'Ordenar por' segmented control.**

## Performance

- **Duration:** about 25 min
- **Completed:** 2026-12-30
- **Tasks:** 2 (1 tracer, 1 TDD)
- **Files modified:** 9 (4 created, 5 modified)

## Accomplishments

- Search 'Buscar por nombre' narrows rows on every keystroke, ignoring case and accents, with a 44px clear button; the query is matched as plain text (no RegExp, T-02-10).
- Collapsed 'Filtros' panel with Categoría, Pagó and Período selects; the button reads 'Filtros (N)'; one column below sm, three from sm.
- Category filter matches the resolved category from any source and only expense rows (D-11); 'Sin categoría' matches rows resolved to none.
- Period presets (Este mes, Últimos 3 meses, Este año) and one entry per month present, computed from an injected `today`; `todayIso()` is the only new clock read.
- Summary line «{N} movimientos · {total}» (or «1 movimiento · {total}») with 'Limpiar filtros' whenever anything is active; total is integer cents formatted once.
- 'Nada coincide con tu búsqueda' empty state with body text and a way back.
- Fecha/Importe toggle replaced by `SegmentedControl` in a group named 'Ordenar por'.

## Task Commits

1. **Task 1: Tracer, search with summary and way back** - `b9adc18` (feat)
2. **Task 2 RED: failing filter and panel tests** - `e174fa0` (test)
3. **Task 2 GREEN: category, payer and period filters in the panel** - `04483eb` (feat)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] src/App.dom.test.tsx asserted the old Importe button**
- **Found during:** Task 1
- **Issue:** the full suite failed on `getByRole('button', { name: 'Importe' })` once the toggle became radios; the file is not in the plan's file list.
- **Fix:** changed the one assertion to `getByRole('radio', { name: 'Importe' })`.
- **Files modified:** src/App.dom.test.tsx
- **Commit:** b9adc18

**2. [Rule 1 - Bug] Two wrong expectations in my own GREEN-phase tests**
- **Found during:** Task 2 GREEN
- **Issue:** the year-boundary case expected one month where today 2027-01-05 correctly keeps 2026-12 and 2026-11; the category test used `getByText('Supermercado')` where the name and the pill both match.
- **Fix:** corrected both expectations; no implementation change. They were committed with the GREEN commit rather than as a separate `test` commit.
- **Commit:** 04483eb

**Total deviations:** 2 auto-fixed (1 blocking, 1 test bug). **Impact:** none on scope.

The plan's `<verify>` uses `--project node` / `--project dom`; this repo has no vitest projects, so the full `npx vitest run` was used (as the orchestrator instructed).

## Verification

- `npx vitest run`: 454 passed (454). `npm run -s typecheck`: clean. `npx biome check .`: clean.
- Acceptance greps: `todayIso`, `filterRows`, `periodMonths`, 'Nada coincide con tu búsqueda', 'Ordenar por', 'Últimos 3 meses' present; no `new RegExp` and no `Temporal.Now` in `src/domain/filter.ts`; `getByRole('radio'` present in ExpenseList.dom.test.tsx.

## TDD Gate Compliance

Task 2: `test(02-09)` `e174fa0` failed on assertions (13 failing tests on planned behavior; `periodMonths` was still missing, so one suite also failed typecheck), followed by `feat(02-09)` `04483eb` green. Task 1 is a tracer and was committed as one `feat` with its tests.

## useEffect review

No `useEffect` or `useLayoutEffect` was added. `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing. Search and filters are controlled state updated in `onChange`; `visible`, `months` and the summary are derived with `useMemo` or inline; the panel's open flag is a plain `useState`.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None. T-02-10 is mitigated: the query goes through `nameKey` and `String#includes`, and `filter.ts` contains no regular expression built from input.

## Next Phase Readiness

Ready for 02-10: the group-by-name view can take `visible` (the filtered rows) from `ExpenseList`.

## Self-Check: PASSED

- Created files exist: filter.ts, FilterBar.tsx, FilterBar.dom.test.tsx, filter.test.ts.
- Commits `b9adc18`, `e174fa0`, `04483eb` are on HEAD.
