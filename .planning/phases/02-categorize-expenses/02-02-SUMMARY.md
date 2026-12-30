---
phase: 02-categorize-expenses
plan: 02
subsystem: domain
tags: [categorization, resolver, name-key, tags, tricount, vitest]

requires:
  - phase: 02-categorize-expenses
    provides: "LedgerRow.tricount { standard, custom } (plan 02-01)"
provides:
  - "nameKey (D-09) and labelKey (D-04) helpers"
  - "Predefined catalog of 10 categories with the reserved 'none' id (D-16)"
  - "TagsData shape, frozen EMPTY_TAGS, assignName and setException reducers (D-06)"
  - "categorizeRows resolver: Tricount > exception > rule > Sin categoría (D-02), plus scopeCount"
  - "LedgerRow.nameKey"
affects: [02-03 pills, 02-04 tagging, 02-07 suggestions, 02-11 custom categories, 02-14 tags file]


actuals:
  tokens: 60000
  tasks: 3
  commits: 5

tech-stack:
  added: []
  patterns:
    - "Untrusted map keys read with Object.hasOwn and written with a computed-key spread (T-02-02, T-02-07, T-02-22)"
    - "Derived values (Tricount label match, resolved category) computed at resolve time and never stored"

key-files:
  created:
    - src/domain/names.ts
    - src/domain/categories.ts
    - src/domain/tags.ts
    - src/domain/categorize.ts
    - tests/domain/names.test.ts
    - tests/domain/tags.test.ts
    - tests/domain/categorize.test.ts
  modified:
    - src/domain/normalize.ts
    - tests/domain/ledger.test.ts

key-decisions:
  - "D-06 as written: setException always stores the pinned category, even when it equals the current rule; RESEARCH Pitfall 3 (drop an exception equal to the rule) not adopted"
  - "scopeCount leaves Tricount-locked rows out so the 'Todos (N)' count states what a rule will change"
  - "On a duplicate label key the predefined category keeps the label (predefined come first in the byLabel map)"

patterns-established:
  - "Resolver levels live in resolveCategory in D-02 order; 02-07 slots the suggestion level between rule and none without reordering"

requirements-completed: [CAT-01, CAT-02, CAT-04]

coverage:
  - id: D1
    description: "The app ships exactly the 10 predefined categories with stable std: ids and fixed palette colors; 'none' is the reserved explicit Sin categoría target"
    requirement: CAT-01
    verification:
      - kind: unit
        ref: "tests/domain/categorize.test.ts#ships exactly the 10 predefined ids in catalog order"
        status: pass
    human_judgment: false
  - id: D2
    description: "One name rule resolves every ledger row whose name normalizes to the same key, including rows that appear in a later snapshot; prototype-key names never resolve through inherited properties"
    requirement: CAT-02
    verification:
      - kind: unit
        ref: "tests/domain/categorize.test.ts#gives every row with the same normalized name the rule category"
        status: pass
      - kind: unit
        ref: "tests/domain/categorize.test.ts#resolves a row that only shows up in a later snapshot"
        status: pass
      - kind: unit
        ref: "tests/domain/names.test.ts#nameKey (D-09)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Resolver precedence Tricount category (locked) > per-expense exception > name rule > Sin categoría, with the D-04 mapping, D-15 unmapped values and label-matched custom text"
    requirement: CAT-04
    verification:
      - kind: unit
        ref: "tests/domain/categorize.test.ts#Tricount category (D-02, D-03, D-04, D-15)"
        status: pass
      - kind: unit
        ref: "tests/domain/categorize.test.ts#per-expense exception (D-02, D-06)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Reducers return new objects, leave their input unchanged, clear only the originating row's exception on 'Todos', and scopeCount counts non-locked expense rows of a name"
    requirement: CAT-02
    verification:
      - kind: unit
        ref: "tests/domain/tags.test.ts#assignName with fromRowId (D-06)"
        status: pass
      - kind: unit
        ref: "tests/domain/categorize.test.ts#scopeCount"
        status: pass
    human_judgment: false

duration: 14min
completed: 2026-12-30
status: complete
commits: 5
plan_head_before: 36348867b25a06b9665928a0ef968d81256727c3
plan_head_after: 981a07becfb589a554501299acb932f9c66d34ff
---

# Phase 02 Plan 02: Categorization domain Summary

**Pure categorization engine: the D-09 name key, a 10-category catalog with a reserved 'none', rule and exception reducers, and a resolver that applies Tricount category > exception > name rule > Sin categoría to every expense row.**

## Performance

- **Duration:** 14 min
- **Started:** 2026-12-30T16:39:00Z (approx.)
- **Completed:** 2026-12-30T16:53:00Z (approx.)
- **Tasks:** 3
- **Files modified:** 9

## Accomplishments
- `nameKey` (NFD, combining marks removed, locale-independent lower-case, whitespace collapsed; digits, punctuation and emoji kept) keys name rules; `labelKey` additionally drops emoji and punctuation for matching Tricount custom text.
- `categorizeRows` resolves each expense row (including SETTLED ones) by D-02 order; income, settle-up and unknown rows resolve to none; dangling ids degrade and never throw.
- `assignName` (with optional `fromRowId`) and `setException` are pure, return new objects and write through computed-key spreads; `EMPTY_TAGS` is deeply frozen.
- `TRICOUNT_MAP` locks the seven mapped enum values; SHOPPING, INSURANCE and OTHER stay unmapped (D-15); custom text is matched to live labels at resolve time and never stored.
- `scopeCount` gives the N of 'Todos "<nombre>" (N)' leaving Tricount-locked rows out.

## TDD record (Tasks 2 and 3)

- **RED (Task 2, `074c8de`):** 12 target tests (setException, `assignName` with `fromRowId`, exception precedence, scope count) ran and failed with `TypeError: setException is not a function` / `scopeCount is not a function`, in test bodies (no collection or syntax failure). Semantic assessment: they failed because the planned behavior did not exist, which is the intended reason. The `assignName`/`setException` fixture was first built at describe level, which failed the whole file at collection; it was moved into a function so each target test fails on its own before committing RED.
- **GREEN (Task 2, `19dba65`):** `withoutKey`, `setException`, `assignName(..., fromRowId)`, exception level in `resolveCategory`, `scopeCount`; 293 tests passed.
- **RED (Task 3, `37ca21b`):** 20 target tests failed (`labelKey`/`tricountCategoryId` not functions, `TRICOUNT_MAP` undefined, mapped rows resolving to none). The fall-through tests for unmapped values already passed, as expected (that behavior exists from Task 2).
- **GREEN (Task 3, `981a07b`):** `labelKey`, `TRICOUNT_MAP`, `tricountCategoryId`, `ResolveContext.byLabel`, Tricount level first in `resolveCategory`; 319 tests passed.
- **REFACTOR:** none needed.
- No `gsd_run check tdd-red-evidence` classifier run: the plan is `type: execute` and `workflow.tdd_mode` is not set.

## Task Commits

1. **Task 1: Tracer, name rule through normalize, reducer and resolver** - `a5a233e` (feat)
2. **Task 2 RED: failing tests for exceptions and scope count** - `074c8de` (test)
3. **Task 2 GREEN: exception outranks rule, scope count** - `19dba65` (feat)
4. **Task 3 RED: failing tests for Tricount mapping and labelKey** - `37ca21b` (test)
5. **Task 3 GREEN: Tricount category locks the row** - `981a07b` (feat)

**Plan metadata:** committed separately (docs: complete plan)

## Files Created/Modified
- `src/domain/names.ts` - `nameKey`, `labelKey`
- `src/domain/categories.ts` - palette ids, `Category`, `UNCATEGORIZED_ID`, predefined catalog and lookups
- `src/domain/tags.ts` - `TagsData`, frozen `EMPTY_TAGS`, `assignName`, `setException`
- `src/domain/categorize.ts` - `Source`, `Resolved`, `ResolveContext`, `TRICOUNT_MAP`, `tricountCategoryId`, `resolveNameLevel`, `resolveCategory`, `categorizeRows`, `scopeCount`
- `src/domain/normalize.ts` - `LedgerRow.nameKey`
- `tests/domain/{names,tags,categorize}.test.ts` - new; `tests/domain/ledger.test.ts` - `nameKey` in `row()` and two normalize cases

## Decisions Made
- Followed D-06 literally: "Solo este" always writes an exception, even when equal to the rule.
- `scopeCount` excludes `source === 'tricount'` rows (CONTEXT discretion).
- The shared "no category" result is frozen so a caller cannot mutate it through a returned reference.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. Verification ran under Node 26: `npm run typecheck`, `npx vitest run` (319 tests) and `npx biome check .` are all clean.

## Known Stubs

None.

## Threat Flags

None. T-02-02, T-02-07 and T-02-22 are mitigated (own-property reads via `Object.hasOwn`, computed-key spread writes, frozen `TRICOUNT_MAP`) and covered by 'constructor' / '__proto__' tests; no package was installed (T-02-SC).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- 02-03 and 02-04 can import `categorizeRows`, `scopeCount`, `assignName` and `setException`.
- 02-07 adds the keyword-suggestion level between the rule level and none in `resolveCategory` without reordering the others.

## Self-Check: PASSED

---
*Phase: 02-categorize-expenses*
*Completed: 2026-12-30*
