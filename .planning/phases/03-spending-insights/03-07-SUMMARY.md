---
phase: 03-spending-insights
plan: 07
subsystem: ui
tags: [react, resumen, category-ranking, share, intl, vitest]

requires:
  - phase: 03-spending-insights
    provides: "03-01: categoryTotals (ties by id ascending), countedRows; 03-06: CategoryList drill buttons, es.categoryTitle"
provides:
  - "share(part, total): number | null, null for a zero total"
  - "formatShare(share): es-ES percent text, '<1 %' strictly between 0 and 1 %, '—' for null"
  - "CategoryList ranked rows: amount, share of the filtered Total, bar sized against the largest category, hatched bar for Sin categoría, accessible name"
  - "es.categoryRowLabel(label, amount, share)"
affects: [03-08, 03-09, 03-11]

actuals:
  tokens: 30000
  basis: touched
  tasks: 2
  commits: 2
plan_head_before: 868ca91b2b9512ed60ff6c549b4b2a2d8afdc0f8
plan_head_after: 45f39359d21334c6449724e2e2c7c55045b73453
commits: 2

tech-stack:
  added: []
  patterns:
    - "Hatch as a module-constant inline style (repeating-linear-gradient 45deg on gray-500) for HTML bars; palette bars use data-cat plus the literal class bg-(--cat-chart)"
    - "Share computed in the list from the totals it already receives (their sum is the filtered Total by D-08), so no new prop"

key-files:
  created:
    - src/features/insights/CategoryList.dom.test.tsx
  modified:
    - src/domain/insights.ts
    - src/domain/format.ts
    - src/features/insights/CategoryList.tsx
    - src/i18n/es.ts
    - tests/domain/insights.test.ts
    - tests/domain/format.test.ts

key-decisions:
  - "The grand total for shares is the sum of the category totals CategoryList receives; D-08 makes it equal to the filtered Total, so InsightsPage needs no new prop"
  - "A category id that no longer resolves is hatched like Sin categoría, matching the label fallback to es.uncategorized"

requirements-completed: [INS-02, INS-10]

coverage:
  - id: D1
    description: "Gasto por categoría lists every category with spending, largest first, each with its amount and its share of the filtered Total"
    requirement: INS-02
    verification:
      - kind: unit
        ref: "src/features/insights/CategoryList.dom.test.tsx (lists the categories largest first with amount and share of the Total)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Each bar is sized against the largest category (not the Total), at least 2px when above 0; a category below one percent prints '<1 %'"
    requirement: INS-02
    verification:
      - kind: unit
        ref: "src/features/insights/CategoryList.dom.test.tsx (sizes each bar against the largest category; shows <1 % and a 2px bar)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Sin categoría is the hatched row (no data-cat, repeating-linear-gradient) and palette categories fill with their --cat-chart color"
    requirement: INS-02
    verification:
      - kind: unit
        ref: "src/features/insights/CategoryList.dom.test.tsx (fills a category bar with its chart color and Sin categoría with the hatch)"
        status: pass
    human_judgment: true
    rationale: "jsdom pins the style and class, not how the hatch and the bars read in light and dark; the visual pass is collected in 03-11."
  - id: D4
    description: "The printed category amounts add up to the Total tile to the cent"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "src/features/insights/CategoryList.dom.test.tsx (prints amounts that add up to the Total tile) and tests/domain/insights.test.ts (adds up to the Total of summarize)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Share and formatShare boundaries (0.0099 is '<1 %', 0.01 is '1 %', zero Total is null and '—') and equal-total ordering by id on any input order"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "tests/domain/format.test.ts (formatShare); tests/domain/insights.test.ts (share; puts equal totals in ascending id order whatever the input order)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Each row is a button whose accessible name reads «{categoría}: {importe}, {share}. Ver gastos»"
    requirement: INS-02
    verification:
      - kind: unit
        ref: "src/features/insights/CategoryList.dom.test.tsx (aria-label of every row)"
        status: pass
    human_judgment: true
    rationale: "The label is asserted as an attribute; how a screen reader announces it needs assistive technology (03-11)."

duration: 7min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 7: Ranked category rows Summary

**Gasto por categoría rows now show amount, share of the filtered Total (with '<1 %' and '—' edges via Intl) and a bar sized against the largest category, hatched for Sin categoría, each row labelled «{categoría}: {importe}, {share}. Ver gastos»**

## Performance

- **Duration:** about 7 min
- **Completed:** 2026-12-31
- **Tasks:** 2 (2 commits: tracer, tests)
- **Files modified:** 7 (1 created, 6 modified)

## Accomplishments
- `share(part, total)` returns `null` for a zero total and `part / total` otherwise; `formatShare` prints `<1 %` strictly between 0 and 1 %, `1 %` at exactly 1 %, `—` for null, through one module-level `Intl.NumberFormat('es-ES', { style: 'percent' })`.
- `CategoryList` rows are two lines: label, amount, share, chevron; then an 8px track with a fill whose width is `total / largest` (minimum 2px above 0). Palette categories carry `data-cat` and `bg-(--cat-chart)`; Sin categoría (and an unresolved id) uses a hatch constant.
- The row's `aria-label` comes from `es.categoryRowLabel`; the amounts sum to the Total tile in a DOM test.
- Node tests pin the share boundaries, the zero-Total case, the category totals against `summarize`, and tie ordering on reversed input.

## Task Commits

1. **Task 1: Tracer, a category row shows its amount, share and a relative bar** - `10c8fa0` (feat)
2. **Task 2: Share boundaries and equal-total ordering pinned by node tests** - `45f3935` (test)

**Plan metadata:** committed in the docs(03-07) commit that follows this file.

## Files Created/Modified
- `src/domain/insights.ts` - `share`
- `src/domain/format.ts` - `formatShare`
- `src/features/insights/CategoryList.tsx` - ranked rows with share and bar
- `src/features/insights/CategoryList.dom.test.tsx` - 5 DOM tests (new)
- `src/i18n/es.ts` - `categoryRowLabel`
- `tests/domain/insights.test.ts`, `tests/domain/format.test.ts` - boundary, zero-Total and ordering cases

## Decisions Made
- Grand total for shares is the sum of the received category totals (D-08), so `InsightsPage` is untouched.
- An id that no longer resolves is hatched together with its fallback label, so the bar never shows a color the label does not name.
- No `useEffect` or `useLayoutEffect` was added (guard grep over CategoryList.tsx returns 0), so there is nothing to justify under the CLAUDE.md React rule.

## Deviations from Plan

### Test fixture adjustment

The tracer test fixture in the plan lists three categories of 600, 300 and 100 plus an untagged row with printed shares 60/30/10 %. With an untagged row of non-zero amount those shares cannot all hold, so the fixture is 600, 300 and 90 with a 10 untagged (shares 60, 30, 9 and 1 %; bars 100 %, 50 %, 15 % of the largest). Intent (rows, shares, relative bars, hatch, sum equals Total) is unchanged. Not a code deviation.

Task 2 tests were green on first run, as the plan anticipated (`Task 1 and 03-01 followed the rules`), so no fix to `src/domain` was needed. The plan is `type: execute`, so there is no TDD gate compliance section.

**Total deviations:** 0 code deviations. **Impact:** none.

## Issues Encountered
None. Full suite: 54 files, 1138 tests pass; typecheck and Biome clean.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-11: the bar width is a number computed from integer cents with a percent suffix, the hatch is a module constant, and no label, id or name reaches a style string or class name. No package installed (T-03-SC).

## Next Phase Readiness
- The ranked-row look (bars, hatch, truncation, hover and pressed fills in both schemes) and the screen-reader name of a row are collected in 03-11.
- `share` and `formatShare` are available to the month sheet and the Pagado por card.

## Self-Check: PASSED

- Files exist: `src/features/insights/CategoryList.dom.test.tsx`, `src/features/insights/CategoryList.tsx`, this SUMMARY.
- Commits 10c8fa0 and 45f3935 are ancestors of HEAD; `git rev-list --count` from the plan base is 2.
- All task acceptance greps pass; effect-hook guard returns no match; full vitest, typecheck and lint exit 0.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
