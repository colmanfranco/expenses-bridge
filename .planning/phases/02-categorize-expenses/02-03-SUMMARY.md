---
phase: 02-categorize-expenses
plan: 03
subsystem: ui
tags: [zustand, persist, category-pill, tags, localStorage, react]

requires:
  - phase: 02-categorize-expenses
    provides: "categorizeRows resolver, TagsData, EMPTY_TAGS, assignName and setException reducers (plan 02-02)"
provides:
  - "useTagsStore: persisted 'eb:tags' store (version 1) keyed by share token, with useTags and tagsFor"
  - "CategoryPill with the D-13 looks for rule, exception, Tricount and none"
  - "Every expense row shows its resolved category pill; Tricount rows read 'desde Tricount'"
  - "12-color palette through [data-cat] custom properties and the sheet-up keyframes"
  - "Generic sortExpenses and groupByMonth that keep the categorized row type"
affects: [02-04 tagging sheet, 02-05 tags storage validation, 02-07 suggestions, 02-11 custom categories]

actuals:
  tokens: 60000
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "Persisted zustand store mirroring appStore: createJSONStorage(() => browserStorage), partialize, shape-only merge"
    - "Selector returns the stored object or the frozen EMPTY_TAGS, never a fresh object"
    - "Pill color through data-cat plus the literal class bg-(--cat); no class name is built from data"

key-files:
  created:
    - src/state/tagsStore.ts
    - src/features/expenses/CategoryPill.tsx
  modified:
    - src/domain/list.ts
    - src/index.css
    - src/features/expenses/ExpenseRow.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/App.tsx
    - src/i18n/es.ts
    - src/features/expenses/ExpenseList.dom.test.tsx

key-decisions:
  - "The 'eb:tags' shape byToken[token] = { customCategories, nameRules, exceptions, excluded } is the stored format; 02-05 validates and pins it"
  - "tagsFor reads byToken through Object.hasOwn so a share token such as 'constructor' cannot resolve an inherited property"
  - "Dimming of non-counting rows moved from the li to the name/badge span, amount and meta so the pill is never dimmed (D-17)"

patterns-established:
  - "Only user actions call the store actions; loading, refreshing and rehydrating never write tags"

requirements-completed: [EXP-01, STOR-01]

coverage:
  - id: D1
    description: "Every expense row, including the not-counted SETTLED row, shows a category pill; income and settle-up rows keep their badge and get no pill"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#gives income and settle-up rows no pill and a SETTLED expense a pill that is not dimmed"
        status: pass
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#greys income, settle-up and not-counted rows and badges them"
        status: pass
    human_judgment: false
  - id: D2
    description: "A name rule stored in 'eb:tags' for the token colors every expense whose name normalizes to the key, after a rehydrate through the real store"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#colors every row of a stored name rule, also after a rehydrate (CAT-02, STOR-01)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A first visit has no 'eb:tags' key, useTags returns the frozen EMPTY_TAGS by identity, every pill reads Sin categoría and rendering writes nothing"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#shows Sin categoría on every expense on a first visit and reads EMPTY_TAGS by identity"
        status: pass
    human_judgment: false
  - id: D4
    description: "Exception pill shows a white dot, explicit none shows the neutral pill, a Tricount-categorized row shows a locked pill reading 'desde Tricount, no se puede cambiar aquí' plus the 'desde Tricount' line"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#marks an exception with a white dot and leaves the rule pill without one"
        status: pass
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#shows the neutral Sin categoría pill for an explicit none rule"
        status: pass
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#locks a Tricount-categorized row and says where the category comes from"
        status: pass
    human_judgment: false
  - id: D5
    description: "Visual fit of the row layout (pill slot, truncation, sticky month headers in one scroll column) on a phone width"
    requirement: EXP-01
    human_judgment: true
    rationale: "Class names are asserted, but how the row looks at phone width and with long names is a visual judgment no jsdom test makes"

duration: 7min
completed: 2026-12-30
status: complete
commits: 3
plan_head_before: ddfd038262dafac937923507ed724dd0d88bafc3
plan_head_after: 74efb3eb2da723294681782429265621df921753
---

# Phase 02 Plan 03: Persisted tags and category pills Summary

**A zustand store persisted under 'eb:tags' (keyed by share token) feeds `categorizeRows`, and every expense row now shows its resolved category as a pill: solid for a rule, a white dot for an exception, neutral for none, and locked with "desde Tricount" for entries Tricount already categorized.**

## Performance

- **Duration:** 7 min
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments
- `useTagsStore` (`eb:tags`, version 1, `byToken`) mirrors `appStore`, hydrates synchronously, has shape-only `merge` (02-05 replaces it), and exposes `assignName` and `setException` actions; nothing writes tags on load, refresh or rehydrate.
- `useTags(token)` returns the stored object or the frozen `EMPTY_TAGS` by identity.
- `ExpenseList` takes `token`, memoizes `categorizeRows(ledger.rows, tags)` above the empty-ledger early return and feeds both the month and the amount view; `App.tsx` passes the token.
- `ExpenseRow` follows the UI-SPEC layout (pill on line 2 for expense rows only, a third line for Tricount rows); dimming no longer touches the pill.
- `CategoryPill` renders rule, exception (white dot), Tricount (sr-only locked suffix) and none looks; labels are React text nodes.
- 12-color `[data-cat]` palette and `@keyframes sheet-up` added to `src/index.css`; `sortExpenses` and `groupByMonth` are generic.

## TDD record (Task 2)

- **RED (`f844f3f`):** two of the five new cases failed in the test bodies: the exception case (`toHaveClass` on a missing dot) and the Tricount case (pill text was 'Supermercado', not the locked text). The remaining cases (explicit none, no pill on income and settle-up, SETTLED pill not dimmed, empty ledger) already passed on the Task 1 code, as expected. Semantic assessment: the failures came from the planned behavior being absent, not from a syntax or collection error.
- **GREEN (`74efb3e`):** exception dot, locked suffix, `fromTricount` line; 326 tests passed.
- **REFACTOR:** none needed.

## Task Commits

1. **Task 1: Tracer, tags store and a pill on every expense row** - `d0c9b19` (feat)
2. **Task 2 RED: failing tests for exception dot and locked Tricount pill** - `f844f3f` (test)
3. **Task 2 GREEN: exception dot and locked pill with the desde Tricount line** - `74efb3e` (feat)

**Plan metadata:** committed separately (docs: complete plan)

## Files Created/Modified
- `src/state/tagsStore.ts` - persisted `eb:tags` store, `useTags`, `tagsFor`
- `src/features/expenses/CategoryPill.tsx` - pill with the D-13 looks
- `src/features/expenses/ExpenseRow.tsx` - new row layout, pill slot, line 3 for Tricount rows
- `src/features/expenses/ExpenseList.tsx` - `token` prop, `useTags` and `categorizeRows` in `useMemo`
- `src/App.tsx` - `token === null` joins the paste/loading/error branch, `token` passed down
- `src/domain/list.ts` - generic sort and group helpers
- `src/index.css` - palette custom properties, `sheet-up` keyframes
- `src/i18n/es.ts` - `uncategorized`, `fromTricount`, `lockedSuffix`
- `src/features/expenses/ExpenseList.dom.test.tsx` - token on every render, store reset, dimming and pill cases

## useEffect review

No `useEffect` or `useLayoutEffect` added: `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` prints nothing. The tags are derived with `useMemo`, and the store hydrates synchronously, so no effect is needed.

## Decisions Made
- Stored format `byToken[token] = { customCategories, nameRules, exceptions, excluded }` as the plan specified.
- `tagsFor` uses `Object.hasOwn` since the token is a map key from untrusted input.
- The pill takes `resolved` and `category` as the plan's interface states; the pill stays a plain span until 02-04 adds the button.

## Deviations from Plan

None - plan executed exactly as written. (Test-only detail: the store-reset `beforeEach` clears `localStorage` after `setState`, because persist writes the emptied state and a first visit has no key.)

## Issues Encountered

None. Verification under Node 26: `npm run typecheck`, `npx vitest run` (326 tests, including `src/main.dom.test.tsx`), `npx biome check .` and `npm run check:bundle` are clean.

## Known Stubs

None.

## Threat Flags

None. T-02-01 is mitigated (names and labels are React text nodes; no `dangerouslySetInnerHTML` and no `bg-${` in `src`); no package was installed (T-02-SC).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- 02-04 turns the pill into a button, opens the category sheet and calls `assignName` and `setException` from the store.
- 02-05 replaces the shape-only `merge` with the validating one and pins the format.

## Self-Check: PASSED

---
*Phase: 02-categorize-expenses*
*Completed: 2026-12-30*
