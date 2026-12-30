---
phase: 02-categorize-expenses
plan: 12
subsystem: ui
tags: [categories-screen, usage-counts, header-actions, a11y, tdd]
status: complete

requires:
  - phase: 02-categorize-expenses
    provides: "CategoryForm, createCategory store action and validateCategoryLabel (02-11), categorizeRows and CategorizedRow (02-03), Sheet (02-08)"
provides:
  - "categoryUsage(rows) in src/domain/categorize.ts: per category id { total, assigned, tricount }, for the screen and the delete dialog of 02-13"
  - "CategoriesScreen({ token, ledger, onClose }): full-height Categorías sheet with predefined and custom sections, usage and creation"
  - "Header optional actions slot under the count line; App 'Categorías' header button"
  - "es.refresh = 'Actualizar' and es.refreshGlyph = '↻' with the glyph in an aria-hidden span"
affects: [02-13, 02-14]

actuals:
  tokens: 55000
  basis: touched
  tasks: 2
  commits: 3

plan_head_before: 8d1cb1c91d0d48cf8175af210791ecec0709458d
plan_head_after: 48e310ccf0399b1abe404dd5fe55169dfc4e08ff
commits: 3

tech-stack:
  added: []
  patterns:
    - "Screen-local UI state (the 'creating' flag, the screen's open flag in App) is plain useState; usage counts are derived with useMemo; no effect"
    - "Creation from the screen goes through the same CategoryForm validation and the same store action as the tagging sheet, so there is no writer/validator differential"

key-files:
  created:
    - src/features/categories/CategoriesScreen.tsx
    - src/features/categories/CategoriesScreen.dom.test.tsx
  modified:
    - src/domain/categorize.ts
    - src/features/expenses/Header.tsx
    - src/App.tsx
    - src/i18n/es.ts
    - tests/domain/categorize.test.ts
    - src/features/expenses/Header.dom.test.tsx
    - src/App.dom.test.tsx

key-decisions:
  - "categoryUsage skips every row resolved to 'none', including an explicit 'Sin categoría' rule or exception, so 'none' never appears in the usage map"
  - "While the create form is open it replaces the list inside the Categorías sheet; 'No crear categoría' returns to the list"
  - "The screen builds the id as 'cus:' + crypto.randomUUID() inline instead of importing the helper from ExpenseList, to avoid touching ExpenseList"

patterns-established:
  - "Header takes extra header controls through an optional actions ReactNode rendered in its own flex row under the count line"

requirements-completed: [CAT-07, CAT-08]

coverage:
  - id: D1
    description: "A header 'Categorías' button opens a full-height 'Categorías' dialog listing the 10 predefined categories with usage; the Supermercado row reads '1 movimiento' (the synthetic GROCERIES entry is locked to it); 'Cerrar' removes the dialog"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#paste box to proxy to UI > opens the Categorías screen from the header with the usage of every category"
        status: pass
    human_judgment: false
  - id: D2
    description: "The 'Predefinidas' section has the 10 predefined rows with color dot, label and usage («N movimientos» / «1 movimiento» / «Sin movimientos»), the helper 'Las categorías predefinidas no se pueden eliminar.', no edit or delete control, and 'Sin categoría' is not listed"
    requirement: CAT-08
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > lists the 10 predefined categories without any control, and not Sin categoría"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > counts the expenses of a category, whatever the source"
        status: pass
    human_judgment: false
  - id: D3
    description: "Usage counts expense rows by resolved category whatever the source, and reports the rows assigned by rule or exception and the rows locked by Tricount; income rows, rows resolved to none and an explicit 'Sin categoría' are not counted; a SETTLED expense counts"
    requirement: CAT-08
    verification:
      - kind: unit
        ref: "tests/domain/categorize.test.ts#categoryUsage > counts rule, exception, suggested and Tricount-locked rows under their ids"
        status: pass
      - kind: unit
        ref: "tests/domain/categorize.test.ts#categoryUsage > ignores income rows and rows resolved to none, even an explicit Sin categoría"
        status: pass
      - kind: unit
        ref: "tests/domain/categorize.test.ts#categoryUsage > counts a SETTLED expense"
        status: pass
    human_judgment: false
  - id: D4
    description: "With no custom categories the Personalizadas section shows 'Aún no tienes categorías personalizadas. Crea una para agrupar los gastos a tu manera.'"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > shows the empty message while there are no custom categories"
        status: pass
    human_judgment: false
  - id: D5
    description: "'Nueva categoría' on the screen opens the form with 'Crear categoría' / 'No crear categoría'; cancelling returns to the list and creates nothing; creating stores one custom category with no rule or exception, listed under Personalizadas with 'Sin movimientos'; a taken name is refused with the same inline message as the tagging sheet; a markup label renders as text"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > returns to the list without creating anything on No crear categoría"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > creates a category with no assignment and lists it as unused"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > refuses a name that is taken, like the tagging sheet does"
        status: pass
      - kind: automated_ui
        ref: "src/features/categories/CategoriesScreen.dom.test.tsx#CategoriesScreen > renders a custom label as text, never as markup"
        status: pass
    human_judgment: false
  - id: D6
    description: "The header refresh button and the no-data retry button have the accessible name 'Actualizar', with the '↻' glyph inside an aria-hidden span; Header renders its actions under the count line and no extra row without them"
    requirement: CAT-07
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/Header.dom.test.tsx#Header > hides the refresh glyph from screen readers"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/Header.dom.test.tsx#Header > renders its actions under the count line, and no extra row without them"
        status: pass
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#paste box to proxy to UI > when Tricount fails > lets the user leave a remembered tricount that cannot load, keeping stored snapshots"
        status: pass
    human_judgment: false
  - id: D7
    description: "The Categorías sheet is usable at 375px on a real phone: the Header 'Categorías' button sits in its own row under the count line, a 40-character custom label truncates inside its row, and the form keeps the name input and buttons visible with the keyboard open"
    requirement: CAT-07
    verification: []
    human_judgment: true
    rationale: "Layout at 375px, truncation and the iOS keyboard cannot be asserted in jsdom. Left for the phase's end-of-phase human verification."
---

# Phase 2 Plan 12: Categorías Screen Summary

**A header 'Categorías' button opens a full-height sheet that lists the 10 predefined and the custom categories with how many expenses use each (`categoryUsage`), creates new custom categories through the shared `CategoryForm` and store action, and makes the refresh glyph an aria-hidden span so screen readers announce 'Actualizar'.**

## Performance

- **Duration:** about 20 min
- **Completed:** 2026-12-30
- **Tasks:** 2 (1 tracer, 1 TDD)
- **Files modified:** 9 (2 created, 7 modified)

## Accomplishments

- `categoryUsage(rows)` returns a map of `{ total, assigned, tricount }` per category id over expense rows only; `assigned` is rule plus exception, `tricount` is rows locked by Tricount's category. 02-13's delete dialog can read these without recomputing.
- `CategoriesScreen`: 'Nueva categoría' black button at the top (the screen's only accent fill), 'Predefinidas' section with helper and no controls on its rows, 'Personalizadas' in creation order with a `truncate` label and usage, or the empty message.
- The create form replaces the list while open; submit calls the store's `createCategory(token, { id: 'cus:' + crypto.randomUUID(), label, color }, null)`, so 02-11's `validateCategoryLabel` (taken, too long, 100 cap) applies in the form and again in the store.
- `Header` gets an optional `actions` slot in its own `flex flex-wrap gap-2` row right after the count line; `App` passes the 'Categorías' button and renders the screen while open, in the main branch only.
- `es.refresh` is now 'Actualizar' and `es.refreshGlyph` is '↻', rendered in `<span aria-hidden="true">` in the header and in the retry button.

## Task Commits

1. **Task 1: Tracer, open Categorías from the header and see usage per category** - `f2c234c` (feat)
2. **Task 2 RED: failing tests for create-from-screen, empty custom section and decorative glyph** - `3c9458a` (test)
3. **Task 2 GREEN: create from the screen, empty message, aria-hidden glyph** - `48e310c` (feat)

## Deviations from Plan

### Plan drift handled

**1. [Plan drift] Header.tsx user edits were already committed**
- **Found during:** start of execution
- **Issue:** the plan assumed uncommitted user edits in `src/features/expenses/Header.tsx` and said to keep them. They were committed before this plan ran (commits `5253511`, `521582b`, `1699c04`); the committed Header renders only the `<h1>` title and the `memberNames` prop was removed from Header, App and the Header test.
- **Fix:** built on the committed file and added only the `actions` slot, the `ReactNode` type import and the glyph span. Member names and `memberNames` were not reintroduced and no other line was reformatted (`git diff` of Header.tsx shows only those lines). The plan's flagged assumption that this plan's commit would include the user's edits no longer applies: it did not.
- **Files modified:** src/features/expenses/Header.tsx
- **Commits:** f2c234c, 48e310c

### Auto-fixed Issues

**2. [Rule 1 - Test data] 'Mascotas' in the create test would not read 'Sin movimientos'**
- **Found during:** Task 2 GREEN
- **Issue:** the plan's behavior creates 'Mascotas' and expects 'Sin movimientos', but the synthetic ledger has a 'Con adjunto' entry whose Tricount custom text is 'Mascotas 🐶'. By D-04/A2 a category with that label locks that entry (02-11 documents this), so the row correctly reads '1 movimiento'.
- **Fix:** the create-from-screen test uses 'Plantas', which no synthetic entry matches. App behavior is unchanged and correct.
- **Files modified:** src/features/categories/CategoriesScreen.dom.test.tsx
- **Commit:** 48e310c

**3. [Rule 1 - Test expectation] Task 1 test asserted the sheet had only a 'Cerrar' button**
- **Found during:** Task 2 GREEN
- **Issue:** adding 'Nueva categoría' to the screen (Task 2) made the "no button other than Cerrar" assertion from Task 1 stale.
- **Fix:** it now expects exactly 'Cerrar' and 'Nueva categoría', and still asserts the Predefinidas section itself holds no button.
- **Commit:** 48e310c

**Total deviations:** 1 plan drift, 2 test fixes. **Impact:** none on scope or behavior.

The plan's `<verify>` uses `--project node`, `--project dom`, `npm run lint` and `source ~/.nvm/nvm.sh`; the full `npx vitest run`, `npm run -s typecheck` and `npx biome check .` under Node 26 were used as the orchestrator instructed.

## Verification

- `npx vitest run`: 513 passed (34 files). `npm run -s typecheck`: clean. `npx biome check .`: clean.
- Acceptance: `export function categoryUsage` in `src/domain/categorize.ts`; 'Las categorías predefinidas no se pueden eliminar.', 'Aún no tienes categorías personalizadas.' and `refreshGlyph` in `src/i18n/es.ts`; `actions` and `aria-hidden` in Header (the glyph span is `aria-hidden="true"`); `<CategoriesScreen` in `src/App.tsx`; no `↻ Actualizar` left in `Header.dom.test.tsx` or `App.dom.test.tsx`; no `dangerouslySetInnerHTML` in `src`.
- Tracer gate: the App-level case (header button, screen with usage, close) passed end to end before the expansion task.
- RED for Task 2 (`3c9458a`): 8 cases failed on their planned assertions (empty message and create/cancel/taken/markup cases not finding the form or message; refresh queries not finding the name 'Actualizar'; the glyph not in an aria-hidden element). The actions-slot case already passed over Task 1's implementation, as that slot was built in the tracer.

## TDD Gate Compliance

Task 2: `test(02-12)` `3c9458a` failed on assertions, followed by `feat(02-12)` `48e310c` green. Task 1 is a tracer and was committed as one `feat` with its tests. The plan is `type: execute`, so `gsd_run check tdd-red-evidence` was not used; the RED run was inspected by hand.

## useEffect review

No `useEffect` or `useLayoutEffect` was added. Both `git diff 8d1cb1c -- src ':!*.test.*'` and the prescribed `git diff 521582b -- src ':!*.test.*'` filtered with `grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` return nothing. Usage counts are derived with `useMemo`; the screen's open flag (`categoriesOpen` in `App`) and the form's `creating` flag are plain `useState`, set from click and submit handlers; the sheet is opened by `Sheet`'s ref callback, not an effect.

## Known Stubs

None.

## Threat Flags

None. T-02-20 is mitigated: custom labels render as React text nodes (a DOM test with a `<b>x</b>` label asserts no `b` element) and `src` has no `dangerouslySetInnerHTML`.

## Self-Check: PASSED

- FOUND: src/features/categories/CategoriesScreen.tsx
- FOUND: src/features/categories/CategoriesScreen.dom.test.tsx
- FOUND: commits f2c234c, 3c9458a, 48e310c
