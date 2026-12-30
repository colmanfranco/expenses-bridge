---
phase: 02-categorize-expenses
plan: 01
subsystem: api
tags: [zod, snapshot, proxy, normalize, tricount]

requires:
  - phase: 01-live-data
    provides: snapshot contract, projection, normalize and the synthetic fixtures
provides:
  - Snapshot entries carry category and categoryCustom (default '')
  - Proxy projection copies category and category_custom as plain strings
  - LedgerRow.tricount = { standard, custom } on every row
affects: [02-02 resolver, 02-03 pills, 02-07 suggestions]

actuals:
  tokens: 30000
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Contract fields added with z.string().default('') so cached older snapshots keep parsing"

key-files:
  created: []
  modified:
    - shared/snapshot.ts
    - server/project.ts
    - src/domain/normalize.ts
    - tests/fixtures/synthetic-registry.json
    - tests/fixtures/synthetic-snapshot.json
    - tests/server/project.test.ts
    - tests/domain/ledger.test.ts
    - src/features/expenses/ExpenseList.dom.test.tsx

key-decisions:
  - "Tricount category fields default to '' in the schema, so Phase 1 caches need no version bump"
  - "Raw category strings are carried unchanged; mapping to app categories stays in 02-02 (D-04)"

requirements-completed: [CAT-04, EXP-01]

coverage:
  - id: D1
    description: "Every snapshot entry carries category and categoryCustom; the proxy copies the upstream strings and an absent or non-string value becomes ''"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "tests/server/project.test.ts#projects absent, non-string or null category values to empty strings"
        status: pass
      - kind: unit
        ref: "tests/server/project.test.ts#deep-equals the committed synthetic snapshot"
        status: pass
    human_judgment: false
  - id: D2
    description: "A Phase 1 cached snapshot without the two fields still parses and normalizes to empty tricount values"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "tests/domain/ledger.test.ts#still parses a Phase 1 cached snapshot without the two fields and normalizes it to empty tricount values"
        status: pass
    human_judgment: false
  - id: D3
    description: "Every ledger row carries tricount { standard, custom } copied from its entry, so the resolver can apply the Tricount level of the precedence"
    requirement: CAT-04
    verification:
      - kind: unit
        ref: "tests/domain/ledger.test.ts#carries Tricount's own category into every row's tricount field (D-01)"
        status: pass
    human_judgment: false
  - id: D4
    description: "The proxy request surface (handler, upstream calls, API route) stays byte-identical to 5caedee and no upstream marker reaches the bundle"
    verification:
      - kind: other
        ref: "git diff --quiet 5caedee -- server/handler.ts server/upstream.ts api/tricount.ts; npm run check:bundle"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-30
status: complete
commits: 2
plan_head_before: 521582bba0d765b14cec49ffd750b8721e6d2193
plan_head_after: 637c3c4fc17199dde41f1c19cbe82425a505c0cd
---

# Phase 02 Plan 01: Tricount category contract Summary

**Tricount's own category and custom text now travel from the registry payload through the proxy projection and snapshot schema into every ledger row as `tricount: { standard, custom }`, with `''` defaults that keep Phase 1 caches valid.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-30T16:33:00Z (approx.)
- **Completed:** 2026-12-30T16:39:00Z (approx.)
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Snapshot entries gain `category` and `categoryCustom` (default `''`); the projection copies `category` and `category_custom` through `str()`.
- `LedgerRow.tricount` is filled for every kind of row; the resolver in 02-02 will apply the D-04 mapping.
- Synthetic fixtures carry GROCERIES (e-01), OTHER plus the invented label 'Mascotas 🐶' (e-11), no keys on e-02 and UNCATEGORIZED elsewhere; the projection still deep-equals the snapshot fixture.
- Degradation and cache compatibility are pinned by tests; the proxy handler, upstream module and API route are unchanged.

## Task Commits

1. **Task 1: Tracer, category through projection, schema and ledger row** - `b2e0102` (feat)
2. **Task 2: Degradation to '', Phase 1 cache compatibility, read-only surface** - `637c3c4` (test)

**Plan metadata:** committed separately (docs: complete plan)

## Files Created/Modified
- `shared/snapshot.ts` - entries gain `category` and `categoryCustom` with `''` defaults
- `server/project.ts` - projection copies the two fields; comment updated
- `src/domain/normalize.ts` - `LedgerRow.tricount` and its fill in `rows.push`
- `tests/fixtures/synthetic-registry.json`, `tests/fixtures/synthetic-snapshot.json` - synthetic category values
- `tests/server/project.test.ts`, `tests/domain/ledger.test.ts`, `src/features/expenses/ExpenseList.dom.test.tsx` - new cases and updated literals

## Decisions Made
- `.default('')` on both schema fields rather than a cache version bump, as the plan specified.
- Raw strings carried unchanged; label matching and mapping belong to 02-02.

## Deviations from Plan

None - plan executed exactly as written. (Before starting, the orchestrator committed unrelated Header.tsx edits as 5253511 and 521582b; they are not part of this plan.)

## Issues Encountered

None. Verification used Node 26 via nvm path, as the project requires.

## Known Stubs

None.

## Threat Flags

None. Only the projection changed; T-02-05 (string-only copy through `str()` and schema validation) and T-02-06 (handler, upstream and route diff-clean against 5caedee, `check:bundle` clean) are mitigated.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Ready for 02-02: the resolver can read `row.tricount.standard` and `row.tricount.custom`.
- Full suite under Node 26: 260 tests, typecheck and Biome clean.

## Self-Check: PASSED

---
*Phase: 02-categorize-expenses*
*Completed: 2026-12-30*
