---
phase: 02-categorize-expenses
plan: 11
subsystem: ui
tags: [custom-categories, category-form, color-picker, validation, tagging-sheet, tdd]
status: complete

requires:
  - phase: 02-categorize-expenses
    provides: "TagsData and tagsDataSchema (02-05), tagsStore actions, CategorySheet, ExpenseList row and group sheets (02-08, 02-10), labelKey and tricountCategoryId (02-03)"
provides:
  - "validateCategoryLabel, defaultCustomColor, MAX_LABEL_LENGTH, MAX_CUSTOM_CATEGORIES and UNCATEGORIZED_LABEL in src/domain/categories.ts"
  - "createCategory reducer in src/domain/tags.ts and store action createCategory(token, category, assignment) with the Assignment type"
  - "CategoryForm: name field plus 12-color picker, reusable by the Categorías screen (02-12)"
  - "'Nueva categoría' chip in the row and group tagging sheets (onCreate), absent in the review draft sheet"
affects: [02-12, 03 insights]

actuals:
  tokens: 60000
  basis: touched
  tasks: 2
  commits: 3

plan_head_before: 1699c04302edb1a60b5f5b29340c3aa26f723e56
plan_head_after: b8d5f25340e35c2a834de73cf20fd0e9235eab88
commits: 3

tech-stack:
  added: []
  patterns:
    - "The form error is derived: validateCategoryLabel runs on every render and is shown once a submit has been refused, so it follows the field while the user fixes it; no effect, no error state"
    - "Writer and schema share MAX_LABEL_LENGTH and MAX_CUSTOM_CATEGORIES, and the store refuses a label the form would refuse, so nothing the app writes can fail tagsDataSchema on the next load"

key-files:
  created:
    - src/features/categories/CategoryForm.tsx
    - src/features/categories/CategoryForm.dom.test.tsx
    - tests/domain/categories.test.ts
  modified:
    - src/domain/categories.ts
    - src/domain/tags.ts
    - src/state/tagsStore.ts
    - src/features/expenses/CategorySheet.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/i18n/es.ts

key-decisions:
  - "A new category is refused beyond 100 custom categories ('Ya tienes el máximo de 100 categorías propias.'): tagsDataSchema caps customCategories at 100, so the writer enforces the same bound instead of saving a blob that would be backed up and dropped on reload"
  - "validateCategoryLabel returns 'limit' only when exceptId is undefined (a new category), so renaming one of 100 categories in 02-12 is never blocked"
  - "The store createCategory action skips a category whose label validateCategoryLabel refuses, so a caller that bypasses the form cannot create a duplicate or an over-long label"
  - "The 40-character bound is the single constant MAX_LABEL_LENGTH used by the schema, the validator and the input's maxLength (UTF-16 units, so stricter than the code-point schema bound, never looser)"

patterns-established:
  - "Custom category ids are 'cus:' + crypto.randomUUID() generated in the ExpenseList handler, never in the form"

requirements-completed: [CAT-07]

coverage:
  - id: D1
    description: "From a row's tagging sheet a dashed 'Nueva categoría' chip opens an inline form; 'Crear y asignar categoría' stores the category { id: 'cus:<uuid>', label, color } and the name rule in one store write, the pill reads the new label with its color, the chip is offered after the predefined ones and everything survives a rehydrate"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm in the tagging sheet > creates a custom category from a row, applies it to the name, stores it and offers it next time"
        status: pass
    human_judgment: false
  - id: D2
    description: "The color picker is a group labelled 'Color' with 12 swatches named Rojo to Marrón; the default is the first palette color no category uses (Verde azulado, then Índigo, then the palette cycles)"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm in the tagging sheet > creates a custom category from a row, applies it to the name, stores it and offers it next time"
        status: pass
      - kind: unit
        ref: "tests/domain/categories.test.ts#defaultCustomColor > gives indigo once a teal custom category exists"
        status: pass
    human_judgment: false
  - id: D3
    description: "Empty or emoji-only names, names over 40 characters, names equal to a predefined, custom or 'Sin categoría' label (ignoring case, accents and emoji) and a new category beyond the 100 the schema accepts are refused with an inline message and nothing is created"
    requirement: CAT-07
    verification:
      - kind: unit
        ref: "tests/domain/categories.test.ts#validateCategoryLabel > refuses more than 40 code points and accepts exactly 40, counting an emoji as one"
        status: pass
      - kind: unit
        ref: "tests/domain/categories.test.ts#validateCategoryLabel > refuses a new category beyond the cap the stored schema accepts, but not an edit"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > refuses a name that exists, ignoring case, accents and emoji, and creates nothing"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > refuses 41 characters pasted past maxLength"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > refuses a new category when the stored cap is reached"
        status: pass
    human_judgment: false
  - id: D4
    description: "Creating a custom category whose label matches an entry's Tricount custom text locks that entry to it: after creating 'Mascotas' the 'Con adjunto' row reads 'Mascotas' with 'desde Tricount'"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm in the tagging sheet > creates a custom category from a row, applies it to the name, stores it and offers it next time"
        status: pass
    human_judgment: false
  - id: D5
    description: "Submitting a label that now exists is refused as taken, so creating the same category twice leaves one; the store refuses a duplicate, over-long or reserved label even for a caller that skips the form"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > keeps one category when the same label is submitted again"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > keeps the store itself from writing a label the schema would not load back"
        status: pass
    human_judgment: false
  - id: D6
    description: "'Solo este' makes the new category an exception for that row only, the group sheet writes the name rule, and the review's draft sheet has no 'Nueva categoría' chip"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > with Solo este makes the category an exception for that row only"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > from the group view writes the name rule for the group"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoryForm.dom.test.tsx#CategoryForm validation and scope > offers no Nueva categoría chip in the review draft sheet"
        status: pass
    human_judgment: false
  - id: D7
    description: "On iPhone Safari with the keyboard open the form keeps the name input and buttons visible and scrollable in the sheet; a 40-character label does not overflow a row or chip at 375px; two tabs or devices creating at once never collide on id"
    requirement: CAT-07
    verification: []
    human_judgment: true
    rationale: "Layout on a real iOS keyboard and at 375px, and cross-tab behavior, cannot be asserted in jsdom; ids are crypto.randomUUID and the last tab to persist owns 'eb:tags' as in STOR-01. Left for the phase's end-of-phase human verification."
---

# Phase 2 Plan 11: Custom Categories Summary

**A 'Nueva categoría' chip in the row and group tagging sheets opens an inline name and 12-color form that creates a `cus:<uuid>` category and assigns it in one store write, with labels validated by `labelKey` against predefined, reserved and custom names and bounded by the same 40 and 100 limits the stored schema enforces.**

## Performance

- **Duration:** about 25 min
- **Completed:** 2026-12-30
- **Tasks:** 2 (1 tracer, 1 TDD)
- **Files modified:** 9 (3 created, 6 modified)

## Accomplishments

- `CategoryForm` (labelled `text-base` input, `Color` fieldset of 12 radio swatches named Rojo to Marrón, default first unused palette color) shared by the tagging sheet and, later, the Categorías screen.
- `CategorySheet` takes an optional `onCreate`; with it the chips end in a dashed 'Nueva categoría' chip that swaps the chips for the form while the scope toggle stays above it. The review draft sheet passes none.
- `ExpenseList` creates the category with `cus:` + `crypto.randomUUID()`; the row sheet follows the scope toggle (`Solo este` writes an exception, `Todos` a rule that also clears the row's own exception), the group sheet writes the name rule.
- The store's `createCategory(token, category, assignment)` applies the reducer and the assignment inside one `set`, so the category and its first use persist together.
- `validateCategoryLabel` returns `empty`, `too-long`, `taken` or `limit`; messages are inline under the field.
- A new Tricount-text match is deterministic: creating 'Mascotas' locks the 'Con adjunto' entry to it (D-04, Pitfall 7).

## Task Commits

1. **Task 1: Tracer, create a custom category from a sheet and see it applied, stored and offered next time** - `aff1635` (feat)
2. **Task 2 RED: failing tests for taken, too-long and capped names** - `70484d7` (test)
3. **Task 2 GREEN: refuse taken, too-long and over-cap names inline** - `b8d5f25` (feat)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] New categories capped at 100, matching tagsDataSchema**
- **Found during:** Task 2 (writer and validator bounds, flagged in the execution notes)
- **Issue:** `tagsDataSchema` caps `customCategories` at 100. The plan's form had no cap, so the 101st category would have been saved and then rejected on the next load, backing up and dropping the user's whole tags entry for that tricount.
- **Fix:** `MAX_CUSTOM_CATEGORIES` and `MAX_LABEL_LENGTH` are exported from `categories.ts` and now used by the schema, the validator and the input. `validateCategoryLabel` adds a `limit` result for a new category (not for an edit); `es.labelLimit` is 'Ya tienes el máximo de 100 categorías propias.'. The store action also refuses a label the validator refuses.
- **Files modified:** src/domain/categories.ts, src/domain/tags.ts, src/state/tagsStore.ts, src/features/categories/CategoryForm.tsx, src/i18n/es.ts
- **Verification:** `tests/domain/categories.test.ts` (cap, schema accepts 100 and a 40-code-point emoji label), the DOM cap test, the store test
- **Commit:** b8d5f25

**2. [Rule 1 - Test bug] Wrong expectation in the RED commit**
- **Found during:** Task 2 GREEN
- **Issue:** the 'cycles the palette when every color is in use' test expected 'red', but with two custom categories the fallback `PALETTE_IDS[2 % 12]` is 'amber'. A `sed -i` meant to fix it failed on macOS before the RED commit, so the wrong expectation was committed.
- **Fix:** expectation corrected to 'amber' in the GREEN commit. Behavior of `defaultCustomColor` is unchanged.
- **Commit:** b8d5f25

**Total deviations:** 2 auto-fixed (1 Rule 2, 1 Rule 1 in a test). **Impact:** one extra user-visible message (the cap); no scope change otherwise.

The plan's `<verify>` uses `--project node`, `--project dom` and `npm run lint`; the full `npx vitest run`, `npm run -s typecheck` and `npx biome check .` were used as the orchestrator instructed.

## Verification

- `npx vitest run`: 500 passed (33 files). `npm run -s typecheck`: clean. `npx biome check .`: clean.
- Acceptance greps: 'Verde azulado', 'Crear y asignar categoría', 'Ya existe una categoría con ese nombre.' in `es.ts`; `randomUUID` in `ExpenseList.tsx`; `export function createCategory` in `tags.ts`; `export function validateCategoryLabel` in `categories.ts` all present; no `dangerouslySetInnerHTML` in `src`.
- RED for Task 2 (`70484d7`): the cases failed on their planned assertions (`expected null to be 'too-long'`, `expected null to be 'taken'`, `expected null to be 'limit'`, and the DOM tests not finding the inline messages or finding two categories). The three Task 1 paths (Solo este, group view, draft sheet) already passed over the Task 1 implementation, as the plan intends. One RED failure was the wrong 'amber' expectation described above.

## TDD Gate Compliance

Task 2: `test(02-11)` `70484d7` failed on assertions, followed by `feat(02-11)` `b8d5f25` green. Task 1 is a tracer and was committed as one `feat` with its tests. The RED run was inspected by hand; `gsd_run check tdd-red-evidence` was not used because the plan is `type: execute`, not `type: tdd`.

## useEffect review

No `useEffect` or `useLayoutEffect` was added. `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing. The form state is controlled (`useState` for label, color and a `refused` flag), the error is derived during render from `validateCategoryLabel`, `creating` in `CategorySheet` is set from the chip's click handler, and focus uses the `autoFocus` attribute (with a Biome suppression naming why) instead of an effect.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None new. T-02-12 is mitigated: labels are trimmed, capped at 40 code points by the validator and by the schema on load, and rendered only as React text nodes (no raw-HTML API in `src`). T-02-13 is mitigated: ids are `cus:` + `crypto.randomUUID()` and match the schema regex.

## Next Phase Readiness

Ready for 02-12: `CategoryForm` accepts `initial` and `exceptId` for editing, and `validateCategoryLabel(label, custom, exceptId)` skips the cap and the edited category's own label. Deleting a category there should use `exceptId`-free reducers of its own; `createCategory` only appends.

## Self-Check: PASSED

- Created files exist: CategoryForm.tsx, CategoryForm.dom.test.tsx, tests/domain/categories.test.ts.
- Commits `aff1635`, `70484d7`, `b8d5f25` are on HEAD (3 measured from `plan_head_before`).
