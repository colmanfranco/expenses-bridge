---
phase: 03-spending-insights
plan: 05
subsystem: ui
tags: [tailwind, dark-mode, theme-tokens, control-states, vitest]

requires:
  - phase: 03-spending-insights
    provides: "03-03: surface, accent, on-accent tokens, outline-accent, dark --cat-chart per palette id"
provides:
  - "CategoryPill suggestion outline and dot on --cat-chart; solid pills keep --cat with white text"
  - "CategorySheet chips, current-chip ring-accent with ring-offset-surface, and accent confirm button with all control states"
  - "SuggestionStrip, MonthGrid, ReviewSheet and PushPreview on the tokens with hover, pressed and accent focus states"
affects: [03-06, 03-11]

actuals:
  tokens: 30000
  basis: touched
  tasks: 2
  commits: 2
plan_head_before: 9197b9a4f8d70d684dfecc0d99c67df48c449026
plan_head_after: 7d02374444ebab9aaa98e9e2b9864de882a81b30
commits: 2

tech-stack:
  added: []
  patterns:
    - "Pill hover and pressed live on the chip span through group-hover and group-active (the button's 44px hit area stays unpainted); solid fill uses brightness, dashed pill Surface recipe, neutral pill Filled recipe"
    - "Chips guard hover and pointer with enabled: so a disabled (blocked) category stays still"

key-files:
  created: []
  modified:
    - src/features/expenses/CategoryPill.tsx
    - src/features/expenses/CategorySheet.tsx
    - src/features/expenses/CategorySheet.dom.test.tsx
    - src/features/expenses/SuggestionStrip.tsx
    - src/features/expenses/ExpenseList.dom.test.tsx
    - src/features/expenses/MonthGrid.tsx
    - src/features/expenses/ReviewSheet.tsx
    - src/features/expenses/PushPreview.tsx

key-decisions:
  - "Pill pressed feedback is brightness-75, not the old scale-95 and shadow, because Control States allow color changes only"
  - "The PushPreview banner button sits on a gray-50 block, so it takes the Filled recipe (hover:bg-gray-200) instead of Surface, which would be invisible in dark"

patterns-established:
  - "Filled chip: enabled:hover:brightness-90 enabled:active:brightness-75; dashed 'Nueva categoría' chip: Surface recipe"

requirements-completed: [INS-10]

coverage:
  - id: D1
    description: "Suggestion pills draw their dashed outline and 8px dot with --cat-chart; solid pills keep the --cat fill with white text"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "npx vitest run --project dom src/features/expenses/ExpenseList.dom.test.tsx (pill states; data-cat unchanged) plus grep -c cat-chart CategoryPill.tsx = 2"
        status: pass
    human_judgment: true
    rationale: "Legibility of the lighter outline and dot on the dark surface needs a real browser in dark mode (03-11)."
  - id: D2
    description: "The current chip in the tagging sheet shows ring-2 ring-accent with a ring-offset-surface gap"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx (current chip ring-accent assertions at the two updated lines)"
        status: pass
    human_judgment: true
    rationale: "Whether the ring and its gap read correctly in both schemes is a visual check (03-11)."
  - id: D3
    description: "Pill, chips, suggestion strip, review checkbox, month tiles, year arrows and the confirm buttons of the tagging, review and push sheets have hover, pressed and accent focus states"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "acceptance greps: hover: present in SuggestionStrip, ReviewSheet and PushPreview; full vitest run (53 files, 1119 tests); typecheck; biome"
        status: pass
    human_judgment: true
    rationale: "Class presence is grepped; whether each state is visible and legible in dark needs a visual pass (03-11)."
  - id: D4
    description: "No white, black or fixed red literal remains in CategoryPill, CategorySheet, SuggestionStrip, MonthGrid, ReviewSheet or PushPreview"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "both task acceptance greps for the literal classes return 0"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 5: Gastos list screens on tokens Summary

**Pill, tagging sheet, suggestion strip, month grid, review sheet and push preview migrated to the surface and accent tokens, with the suggestion outline and dot on the per-theme --cat-chart shade and every control given hover, pressed and accent focus states**

## Performance

- **Duration:** about 6 min
- **Completed:** 2026-12-31
- **Tasks:** 2 (2 commits)
- **Files modified:** 8

## Accomplishments
- Suggestion pills outline and dot with `--cat-chart` (lighter in dark), solid pills keep `--cat` and white text; the pill button's hover and pressed look is color-only through `group-hover`/`group-active` on the chip.
- CategorySheet: chips get accent focus and brightness hover/pressed (guarded by `enabled:`), the current chip ring is `ring-2 ring-accent ring-offset-2 ring-offset-surface`, and the save button is the Accent recipe with disabled styling.
- SuggestionStrip takes the Filled recipe; MonthGrid tiles use `bg-surface` and the accent focus outline; ReviewSheet confirm and PushPreview confirm use the Accent recipe, the checkbox uses `accent-(--color-accent)`, and the secondary and text-style buttons use the Surface or Filled recipe.
- The three plan-named assertions now name `ring-accent` and `.bg-surface`.

## Task Commits

1. **Task 1: Pill, tagging sheet and suggestion strip on the tokens; assertions updated** - `7675c17` (feat)
2. **Task 2: Month grid, review sheet and push preview on the tokens and control states** - `7d02374` (feat)

**Plan metadata:** committed in the docs(03-05) commit that follows this file.

## Files Created/Modified
- `src/features/expenses/CategoryPill.tsx` - `--cat-chart` outline and dot, color-only press recipes, accent focus
- `src/features/expenses/CategorySheet.tsx` - chip states, `ring-accent` current ring, Accent save button
- `src/features/expenses/SuggestionStrip.tsx` - Filled recipe and accent focus
- `src/features/expenses/MonthGrid.tsx` - `outline-accent` focus constant, `bg-surface` tiles
- `src/features/expenses/ReviewSheet.tsx` - Accent confirm, Surface select-all text button, themed checkbox
- `src/features/expenses/PushPreview.tsx` - Accent confirm, Filled banner button, Surface cancel button
- `src/features/expenses/CategorySheet.dom.test.tsx`, `src/features/expenses/ExpenseList.dom.test.tsx` - assertions on the new classes

## Decisions Made
- Pressed feedback on the pill is `brightness-75`; the former `scale-95` and `shadow-sm` broke the Control States rule that only color moves.
- No `useEffect` or `useLayoutEffect` added (class-only changes), so nothing to justify under the CLAUDE.md React rule.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Spec conformance] Pill press recipe replaced scale and shadow**
- **Found during:** Task 1
- **Issue:** `CategoryPill` used `group-hover:shadow-sm group-active:scale-95`, which contradicts the Control States rule (no transform, scale or shadow) the plan implements; the plan asked for `active:brightness-75`.
- **Fix:** Replaced with `group-hover:brightness-90 group-active:brightness-75` (solid), Surface recipe (dashed suggestion), Filled recipe (neutral Sin categoría), applied on the chip so the button's 44px hit area stays unpainted.
- **Files modified:** `src/features/expenses/CategoryPill.tsx`, and the assertion at `src/features/expenses/ExpenseList.dom.test.tsx` line ~305 (`group-active:scale-95` became `group-active:brightness-75`, plus a no-`scale` check). This is a fourth assertion beyond the three the plan named.
- **Commit:** 7675c17

**2. [Rule 1 - Dark legibility] Banner button uses the Filled recipe**
- **Found during:** Task 2
- **Issue:** The PushPreview banner button sits on `bg-gray-50`; Surface recipe `hover:bg-gray-100` maps to the same value in dark and would show no hover.
- **Fix:** `hover:bg-gray-200 active:bg-gray-300` per the UI-SPEC Filled recipe. The sheet's cancel button (on `surface`) uses the Surface recipe.
- **Commit:** 7d02374

**Total deviations:** 2 auto-fixed (2 Rule 1). **Impact:** none on scope; both follow the UI-SPEC.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. Class names stay literals; category color reaches the DOM only through `data-cat` with a palette id (T-03-08); no package installed (T-03-SC).

## Next Phase Readiness
- Gastos list screens are on the tokens; the dark visual pass is collected in 03-11.

## Self-Check: PASSED

- Files exist: the 8 modified files and this SUMMARY.
- Commits 7675c17 and 7d02374 are ancestors of HEAD.
- Full suite 53 files / 1119 tests pass; typecheck and lint clean; literal-class greps return 0 in both tasks.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
