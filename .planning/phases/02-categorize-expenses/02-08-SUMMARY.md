---
phase: 02-categorize-expenses
plan: 08
subsystem: ui
tags: [bulk-review, suggestions, review-sheet, tdd, zustand]

requires:
  - phase: 02-categorize-expenses
    provides: "pendingSuggestions, PendingName, CategoryPill suggestion look, CategorySheet draft mode, tagsStore with validating merge (plans 02-02 to 02-07)"
provides:
  - "confirmSuggestions(tags, choices) reducer and store action: many name rules in one write"
  - "SuggestionStrip: '{N} sugerencias pendientes · Revisar' over the whole tricount, hidden at 0"
  - "ReviewSheet: pending names grouped by category, ticks, draft retarget, select all or none, confirm"
affects: [02-09 filters, 02-10 group view, 02-11 custom categories, 03 insights]

actuals:
  tokens: 60000
  basis: touched
  tasks: 2
  commits: 4

plan_head_before: 26aa146fa882d30661c77c0ab46124f15392c2ee
plan_head_after: f4ed0f1108035e836e240b63da1d8c5f9c6ba9c2
commits: 4

tech-stack:
  added: []
  patterns:
    - "Review-local state (ticks, drafts Map) lives in a sheet the parent mounts only while open, so it starts fresh without an effect"
    - "A nested sheet is a sibling of the review dialog, not a child, so each native dialog stacks in the top layer and Escape closes only the top one"

key-files:
  created:
    - src/features/expenses/SuggestionStrip.tsx
    - src/features/expenses/ReviewSheet.tsx
    - src/features/expenses/ReviewSheet.dom.test.tsx
  modified:
    - src/domain/tags.ts
    - src/state/tagsStore.ts
    - src/features/expenses/ExpenseList.tsx
    - src/i18n/es.ts
    - tests/domain/tags.test.ts

key-decisions:
  - "confirmSuggestions builds one map with Object.fromEntries plus a spread, both of which define own properties, so 'constructor' and '__proto__' names stay own keys; no new stored field, so tagsDataSchema needs no change and no writer/validator differential appears"
  - "A name drafted to 'Sin categoría' moves to a final neutral group and its pill uses source 'none'; other drafts keep the dashed suggestion look because nothing is confirmed yet"
  - "The review uses the Sheet 'full' variant and renders the group count as '1 nombre' / 'N nombres' so the heading reads in full for screen readers"

patterns-established:
  - "Pending count and review lists are derived with useMemo over categorized rows, never stored"

requirements-completed: [CAT-06]

coverage:
  - id: D1
    description: "The strip reads '{N} sugerencias pendientes · Revisar' (singular '1 sugerencia pendiente') counting names, with the accessible name 'Revisar sugerencias pendientes', and is gone when nothing is pending"
    requirement: CAT-06
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#counts pending names, lists them by category and confirms them as name rules in one action"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#leaves an unticked name pending and counts the selection"
        status: pass
    human_judgment: false
  - id: D2
    description: "The review sheet groups pending names by suggested category in catalog order, all ticked with «{count} × · {total}», and Confirmar seleccionadas writes the name rules in one store write and closes"
    requirement: CAT-06
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#counts pending names, lists them by category and confirms them as name rules in one action"
        status: pass
      - kind: unit
        ref: "tests/domain/tags.test.ts#confirmSuggestions (D-12, CAT-06)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Unticking leaves a name pending; tapping its pill opens the tagging sheet without a scope toggle, picking another category moves the name, keeps it ticked and writes nothing until confirm; 'Sin categoría' confirms an explicit none"
    requirement: CAT-06
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#retargets a name in a draft sheet without a scope toggle and writes nothing until confirm"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#confirms an explicit none for a name drafted to Sin categoría"
        status: pass
    human_judgment: false
  - id: D4
    description: "Marcar todas / Desmarcar todas toggles every tick, the footer reads «{k} de {n} seleccionadas», and confirm is disabled at k = 0"
    requirement: CAT-06
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#toggles every tick with Desmarcar todas and Marcar todas and disables confirm at zero"
        status: pass
    human_judgment: false
  - id: D5
    description: "Closing the review (Cerrar) after unticking and retargeting writes nothing; a Tricount-locked row is never pending and bulk confirm never changes it"
    requirement: CAT-06
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#writes nothing when the review is closed after unticking and retargeting"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#counts pending names, lists them by category and confirms them as name rules in one action"
        status: pass
    human_judgment: false
  - id: D6
    description: "An empty review shows 'No quedan sugerencias pendientes.' with no footer; the strip is gone after the last confirm"
    requirement: CAT-06
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx#shows No quedan sugerencias pendientes. and no footer"
        status: pass
    human_judgment: false
  - id: D7
    description: "Confirming the same choices twice gives deep-equal tags, keeps other rules and exceptions, never mutates its input and keeps 'constructor' as an own key"
    requirement: CAT-06
    verification:
      - kind: unit
        ref: "tests/domain/tags.test.ts#confirmSuggestions (D-12, CAT-06)"
        status: pass
    human_judgment: false
  - id: D8
    description: "The review is a full-height sheet whose footer button is the only black fill; the layout at 360px and the visual weight of the strip and group headers"
    requirement: CAT-06
    verification: []
    human_judgment: true
    rationale: "jsdom cannot judge layout, wrapping of the footer on a narrow viewport or visual hierarchy; a person must open the review on a phone-width viewport"

# Metrics
duration: 20min
completed: 2026-12-30
status: complete
---

# Phase 02 Plan 08: Bulk review of keyword suggestions Summary

**A strip counts the names with an unconfirmed suggestion and opens a review sheet that groups them by category, lets the user untick or retarget names in a draft sheet, and confirms the ticked ones as name rules in one store write.**

## Performance

- **Duration:** about 20 min
- **Tasks:** 2 (1 tracer, 1 TDD auto)
- **Files:** 3 created, 5 modified

## Accomplishments

- `confirmSuggestions(tags, choices)` in `src/domain/tags.ts` and the matching store action: one `set`, one map, other rules, exceptions, categories and `excluded` kept, input never mutated.
- `SuggestionStrip` (bordered full-width button, chevron, hidden at 0) and `ReviewSheet` (groups in catalog order, native checkboxes, `«{count} × · {total}»` meta, sticky footer with the count, the select-all toggle and the black confirm button).
- Draft retarget: the row pill opens `CategorySheet` without `scopeCount` (so no scope toggle); the pick goes to a `drafts` Map, ticks the name and closes only the inner sheet. 'Sin categoría' moves the name to a final neutral group and confirms an explicit `none` (D-16).
- `ExpenseList` derives `pending` with `useMemo` over every categorized row (the strip ignores any filter) and mounts the review only while `reviewOpen`.
- Tricount-locked names are never pending (from `pendingSuggestions`) and bulk confirm only writes name rules, so locked rows are unchanged (tracer test asserts the 'Bolt' row keeps 'Ocio' and gets no rule).

## Task Commits

1. **Task 1 (tracer): strip and review sheet confirm pending suggestions in bulk** - `de97676` (feat)
2. **Task 2 RED: failing tests for untick, draft retarget, select all and empty review** - `96fd986` (test)
3. **Task 2 GREEN: untick, retarget in a draft sheet, select all or none** - `0a6baf1` (feat)
4. **Task 2 cleanup: drop an unused import** - `f4ed0f1` (refactor)

Tracer gate: Task 1's verify (full vitest, typecheck, Biome) passed on the committed tree before expansion.

## TDD (Task 2)

- **RED:** 5 target tests in `src/features/expenses/ReviewSheet.dom.test.tsx` (draft retarget, explicit none, select all or none, close without writing, empty review) failed under `npx vitest run src/features/expenses/ReviewSheet.dom.test.tsx --reporter=tap-flat` (exit non-zero; 3 other tests, including the tracer and the untick case, passed). Semantic assessment: the targets executed and failed because the pill had no `onPress`, there was no select-all toggle and no empty state yet, i.e. the planned feature was missing; they are lookup failures (`getByRole` found no element), not load or syntax faults. `gsd_run check tdd-red-evidence` was not run: this plan is `type: execute` with a `tdd="true"` task, not a `type: tdd` plan, so gate enforcement does not apply.
- **GREEN:** `ReviewSheet` with `drafts`, `draftTarget`, select-all toggle, disabled confirm and the empty state; all 425 tests pass.
- **REFACTOR:** one unused import removed (`f4ed0f1`).

## React effects

No `useEffect` or `useLayoutEffect` was added. `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing. Pending names are derived with `useMemo`; ticks and drafts are local state that starts fresh because the parent mounts `ReviewSheet` only while it is open (the no-unnecessary-effects `key`/remount rule); writes happen in the confirm event handler.

## Deviations from Plan

None - plan executed exactly as written. Small choices inside the plan's latitude:

- The group header count reads '1 nombre' / 'N nombres' (string `namesCount`) instead of a bare number, so the heading is meaningful to a screen reader.
- The review uses the `full` Sheet variant because the list can be long (about 1,000 rows in real data).
- The plan-start HEAD ledger (`gsd-plan-head-before-02-08`) was recorded after the first task commit from its parent `26aa146`, so `commits: 4` is the measured count from the 02-07 docs commit.

## Verification

- `npx vitest run`: 425/425 pass (412 before). `npm run typecheck` and `npx biome check .` are clean.
- Acceptance: 'Confirmar seleccionadas' 1, 'Revisar sugerencias pendientes' 1, `export function confirmSuggestions` 1, `confirmSuggestions(token` 1 in `ExpenseList.tsx`, 'No quedan sugerencias pendientes.' 1, 'Desmarcar todas' 1.
- Plan verify used `npx vitest run --project dom`; this repo has no such project, so the full `npx vitest run` covered the DOM tests.

## Flagged for review

- D8: open the review on a 360px viewport and check that the footer wraps cleanly and the black confirm button reads as the single anchor.
- The review's draft sheet offers no 'Nueva categoría' chip (02-11 adds it only to the row and group sheets), as planned.
- Edge CAT-06 (probe category "unclassified") stays unresolved and flagged, as the plan states.

## Known Stubs

None.

## Threat Flags

None. T-02-09 mitigated: names render as React text nodes, drafts use a Map, confirm writes through a spread-based reducer (test with 'constructor' and '__proto__'), and a DOM test proves nothing is written before 'Confirmar seleccionadas' or when the review is closed. No package was installed (T-02-SC). No new persisted field was added, so `tagsDataSchema` is unchanged.

## Next Phase Readiness

Ready for 02-09 (filters; the strip already ignores them) and 02-10 (group view).

## Self-Check: PASSED

- FOUND: src/features/expenses/SuggestionStrip.tsx, src/features/expenses/ReviewSheet.tsx, src/features/expenses/ReviewSheet.dom.test.tsx
- FOUND commits de97676, 96fd986, 0a6baf1, f4ed0f1
- Coverage block: `uat.classify-coverage` returned no errors (7 auto-passed, 1 human judgment).
