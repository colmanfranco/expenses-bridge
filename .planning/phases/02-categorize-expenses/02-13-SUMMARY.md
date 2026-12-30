---
phase: 02-categorize-expenses
plan: 13
subsystem: ui
tags: [categories-screen, delete-category, rename-category, reducers, a11y, tdd]
status: complete

requires:
  - phase: 02-categorize-expenses
    provides: "categoryUsage and CategoriesScreen (02-12), CategoryForm, validateCategoryLabel with exceptId and createCategory (02-11), Sheet dialog variant (02-08)"
provides:
  - "deleteCategory(tags, id, targetId) and updateCategory(tags, id, { label, color }) reducers in src/domain/tags.ts"
  - "Store actions deleteCategory(token, id, targetId) and updateCategory(token, id, patch), one set each"
  - "Editar form and Eliminar dialog on custom rows of the Categorías screen"
affects: [02-14]

actuals:
  tokens: 60000
  basis: touched
  tasks: 2
  commits: 3

plan_head_before: 18d242d9ffe1fe60ee62dc19f4c8a2ba123f0b7e
plan_head_after: 9b0509f14e08c830504622d281ad7f9c2493c0eb
commits: 3

tech-stack:
  added: []
  patterns:
    - "Delete and rename reducers return the same tags object for a std:, 'none' or unknown id, so a double tap or a predefined id is a no-op"
    - "The delete dialog and the edit form are mounted only while open, so their local state (move target, form fields) starts fresh from props; no effect"

key-files:
  created: []
  modified:
    - src/domain/tags.ts
    - src/state/tagsStore.ts
    - src/features/categories/CategoriesScreen.tsx
    - src/i18n/es.ts
    - tests/domain/tags.test.ts
    - src/features/categories/CategoriesScreen.dom.test.tsx

key-decisions:
  - "Moved exceptions stay exceptions even when they equal their name's rule (D-06)"
  - "updateCategory in the store validates the label with validateCategoryLabel(label, custom, id) and ignores an invalid one, so the writer never produces something the form or tagsDataSchema would refuse"
  - "With 0 assigned rows the delete dialog hides 'Mover a' and always moves any leftover rule to explicit 'none'"

requirements-completed: [CAT-07, CAT-08]

coverage:
  - id: D1
    description: "Each custom row has 'Editar' and 'Eliminar' buttons named «Editar categoría «X»» and «Eliminar categoría «X»»; predefined rows have none"
    requirement: CAT-08
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > editing a custom category (CAT-07) > never offers Editar or Eliminar on a predefined row"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > lists the 10 predefined categories without any control, and not Sin categoría"
        status: pass
    human_judgment: false
  - id: D2
    description: "The Eliminar dialog states how many expenses use the category, offers 'Mover a' with Sin categoría first and selected, and 'Mantener categoría' writes nothing; 'Eliminar categoría' moves rules and exceptions to the chosen target and removes the category in one write"
    requirement: CAT-08
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > deleting a custom category (CAT-08) > counts, keeps on Mantener categoría, and moves everything in one write on confirm"
        status: pass
      - kind: unit
        ref: "tests/domain/tags.test.ts#deleteCategory (CAT-08) > moves every rule and exception to the target and removes the category"
        status: pass
    human_judgment: false
  - id: D3
    description: "Moving to Sin categoría stores explicit 'none'; an exception that now equals its name's rule is kept; a second delete, a std: id and 'none' return deep-equal tags; the input is never mutated"
    requirement: CAT-08
    verification:
      - kind: unit
        ref: "tests/domain/tags.test.ts#deleteCategory (CAT-08) > stores an explicit 'none' when the target is Sin categoría"
        status: pass
      - kind: unit
        ref: "tests/domain/tags.test.ts#deleteCategory (CAT-08) > keeps an exception that now equals its name rule"
        status: pass
      - kind: unit
        ref: "tests/domain/tags.test.ts#deleteCategory (CAT-08) > is idempotent: a second delete leaves the tags deep-equal"
        status: pass
      - kind: unit
        ref: "tests/domain/tags.test.ts#deleteCategory (CAT-08) > ignores a std: id, none and an unknown id"
        status: pass
    human_judgment: false
  - id: D4
    description: "The dialog copy covers zero (no 'Mover a'), one and many assigned rows, and the Tricount-locked line in singular and plural"
    requirement: CAT-08
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > delete dialog copy (CAT-08, D-04) > says only the Tricount match when nothing is assigned, and shows no Mover a"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > delete dialog copy (CAT-08, D-04) > uses the singular copy for one assigned row"
        status: pass
    human_judgment: false
  - id: D5
    description: "'Editar' fills the form with the label and color; saving renames and recolors the category (id, position and rules kept, Tricount-text match follows the new label); a taken name is refused, the unchanged label saves, and 'Descartar cambios' writes nothing"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > editing a custom category (CAT-07) > shows the form filled, and renames and recolors everywhere at once"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > editing a custom category (CAT-07) > refuses a taken name but accepts saving the unchanged label"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > editing a custom category (CAT-07) > returns the row unchanged, with no write, on Descartar cambios"
        status: pass
      - kind: unit
        ref: "tests/domain/tags.test.ts#updateCategory (CAT-07) > changes label and color of one category, keeping its id, position and the rules"
        status: pass
    human_judgment: false
  - id: D6
    description: "Layout of the row actions and the stacked delete dialog at 375px on a real phone (button wrap, select with the keyboard, dialog over the full sheet)"
    requirement: CAT-08
    verification: []
    human_judgment: true
    rationale: "Layout and native select behavior on a phone cannot be asserted in jsdom; left for the phase's end-of-phase human verification."
---

# Phase 2 Plan 13: Edit and Delete Custom Categories Summary

**Custom rows on the Categorías screen get 'Editar' (rename and recolor through the shared CategoryForm) and 'Eliminar' (a stacked dialog that counts the affected expenses and the Tricount-locked ones, and moves every rule and exception to a chosen target, 'Sin categoría' by default, in one store write), backed by `updateCategory` and `deleteCategory` reducers that ignore predefined ids.**

## Performance

- **Duration:** about 2 min by the shell clock (start 2026-12-30T16:21:20Z, end 16:22:54Z)
- **Tasks:** 2 (1 tracer, 1 TDD)
- **Files modified:** 6

## Accomplishments

- `deleteCategory(tags, id, targetId)`: when `id` is a custom category, every `nameRules` and `exceptions` value equal to it becomes `targetId` and the category is removed; any other id returns the same tags. Maps are rebuilt with `Object.fromEntries`, so a `constructor` key stays an own key and the input is not mutated.
- `updateCategory(tags, id, { label, color })` replaces only that custom category's label and color, keeping its id and position; the store validates the label with `validateCategoryLabel(label, custom, id)` (02-11's `exceptId` path), so the writer and the stored schema cannot differ.
- Delete dialog (`Sheet` variant 'dialog', stacked over the screen): count copy for 0, 1 and N, 'Mover a' select with 'Sin categoría' first and selected (hidden at 0 assigned), the Tricount-locked line in singular and plural, 'Mantener categoría' and 'Eliminar categoría'. Keep, Escape and the backdrop write nothing.
- 'Editar' swaps the row for `CategoryForm` with 'Guardar nombre y color' and 'Descartar cambios'; after a rename the Tricount-text-locked entry no longer counts (usage went from 3 to 2 in the test).

## Task Commits

1. **Task 1: Tracer, delete a custom category and choose where its expenses go** - `78209e6` (feat)
2. **Task 2 RED: failing tests for rename, recolor and the Tricount line** - `363f893` (test)
3. **Task 2 GREEN: rename or recolor and the Tricount line in the delete dialog** - `9b0509f` (feat)

## Deviations from Plan

None - plan executed exactly as written. The plan's `<verify>` uses `--project node`, `--project dom`, `npm run lint` and `source ~/.nvm/nvm.sh`; the full `npx vitest run`, `npm run -s typecheck` and `npx biome check .` under Node 26 were used as the orchestrator instructed. The singular delete copy and the 'Mantener' path belong to Task 1 in the plan, so the "singular" case and the "no Editar on predefined rows" case already passed at the Task 2 RED run; the other 7 new cases failed on their planned assertions.

## Verification

- `npx vitest run`: 530 passed (34 files). `npm run -s typecheck`: clean. `npx biome check .`: clean.
- Acceptance: `export function deleteCategory` and `export function updateCategory` in `src/domain/tags.ts` (1 each); 'Mantener categoría' and 'Guardar nombre y color' in `src/i18n/es.ts`; `deleteCategory(token` in the screen; no `dangerouslySetInnerHTML` in `src`.
- Tracer gate: the DOM test (count, keep without a write, delete to 'Hogar' in one write, empty Personalizadas copy back) passed before the expansion task.

## TDD Gate Compliance

Task 2: `test(02-13)` `363f893` failed on assertions (3 unit and 4 DOM cases), followed by `feat(02-13)` `9b0509f` green. Task 1 is a tracer, committed as one `feat` with its tests. The plan is `type: execute`, so `gsd_run check tdd-red-evidence` was not used; the RED run was inspected by hand.

## useEffect review

No `useEffect` or `useLayoutEffect` was added: `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing. The edit form and delete dialog are mounted only while open, so their fields and the move target start from props or defaults without a reset effect; the open ids (`editingId`, `deletingId`) are plain `useState` set from click and submit handlers; usage counts stay derived with `useMemo`.

## Known Stubs

None.

## Threat Flags

None. T-02-14 is mitigated: delete acts only on custom ids after the explicit confirmation, moves rules and exceptions and removes the category in one `set`, both reducers ignore `std:` ids, and labels render as React text nodes only.

## Self-Check: PASSED

- FOUND: src/domain/tags.ts, src/state/tagsStore.ts, src/features/categories/CategoriesScreen.tsx, src/i18n/es.ts
- FOUND: commits 78209e6, 363f893, 9b0509f
- Coverage self-check run below.
