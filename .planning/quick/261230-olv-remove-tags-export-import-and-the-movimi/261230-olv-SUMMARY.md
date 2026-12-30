---
phase: quick
plan: 261230-olv
subsystem: expenses-ui
tags: [removal, cleanup, tags, expense-list]
requires: []
provides:
  - "Header actions = Categorías button only"
  - "Rows-only expense list with always-visible Fecha | Importe sort"
affects: [phase-02.1-sync-tags-to-tricount]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - src/App.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/domain/list.ts
    - src/domain/categorize.ts
    - src/i18n/es.ts
    - src/state/tagsStore.ts
    - src/ui/icons.tsx
    - src/features/categories/CategoryForm.dom.test.tsx
    - .planning/phases/02-categorize-expenses/02-UAT.md
    - .planning/phases/02-categorize-expenses/02-CONTEXT.md
    - .planning/REQUIREMENTS.md
    - .planning/STATE.md
decisions:
  - "D-18: tags export/import and the Movimientos | Por nombre view are removed by user decision (2026-12-30); supersedes D-07, D-08"
metrics:
  duration: "about 10 minutes"
  completed: 2026-12-30
status: complete
commits: 2
plan_head_before: 6cfd1e4
plan_head_after: 09bdfad9855dc74f9de180f44b46abcfc3742d5a
actuals:
  tokens: 45000
  basis: touched
  tasks: 3
  commits: 2
---

# Phase quick Plan 261230-olv: Remove tags export/import and the Movimientos | Por nombre view Summary

Tags export/import and the group-by-name view (with its view toggle) are removed completely; the header shows only Categorías and the list always shows rows with the Fecha | Importe sort.

## Accomplishments

- Removed tags export/import (STOR-02): header buttons, import dialog, tags-file module, its tests and fixture, es strings and the `replaceTags` store action.
- Removed the Vista toggle and group-by-name view (EXP-04): the list component, `groupByName` and its types, es keys, `ChevronDownIcon`, and the one test that used the removed radio.
- Persisted `eb:tags` (name, version, migrate, merge, partialize, tagsDataSchema) untouched.
- Planning docs updated: UAT (4 tests), CONTEXT D-18, REQUIREMENTS (EXP-04 and STOR-02 dropped), STATE blocker line. These doc edits are left uncommitted for the orchestrator.

## Commits

- 87045a1: refactor(quick-261230-olv): remove tags export/import
- 09bdfad: refactor(quick-261230-olv): remove Movimientos | Por nombre view toggle and name-group view

## Files deleted

- src/features/tags/ExportImport.tsx
- src/features/tags/ExportImport.dom.test.tsx
- src/domain/tagsFile.ts
- tests/domain/tagsFile.test.ts
- tests/fixtures/tags-file.v1.json
- src/features/expenses/NameGroupList.tsx
- src/features/expenses/NameGroupList.dom.test.tsx
- tests/domain/groupByName.test.ts

## Deviations from Plan

None - plan executed exactly as written. (A one-line wording tweak in the `resolveNameLevel` comment was part of the plan.)

## Effects

No useEffect or useLayoutEffect was added (verified: no added lines in the non-test src diff).

## Verification

- typecheck, Biome lint, Vite build: pass.
- vitest: 33 test files, 522 tests, all passing (baseline was 37 files / 582 tests; the drop is the deleted tests).
- `grep -rnE 'tagsFile|tags-file|ExportImport|replaceTags|tagCounts|ParseFailure|NameGroup|groupByName|ChevronDownIcon|Por nombre' src tests` prints nothing.

## Known Stubs

None.

## Threat Flags

None.

## Self-Check: PASSED

Both commits exist (87045a1, 09bdfad), the eight deleted files are absent, tests/fixtures/tags.v1.json and src/ui/SegmentedControl.tsx remain.
