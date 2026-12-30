---
phase: 02-categorize-expenses
plan: 06
subsystem: ui
tags: [react, radio-group, tagging, exceptions, a11y]

requires:
  - phase: 02-categorize-expenses
    provides: "CategorySheet, ExpenseList target state, tagsStore assignName/setException, scopeCount, exception pill (plans 02-02 to 02-05)"
provides:
  - "SegmentedControl<T>: radio-based segmented control (fieldset, sr-only legend, native radios) reused by scope, sort and view toggles"
  - "CategorySheet: optional scopeCount renders the 'Aplicar a' toggle (Solo este | Todos \"<nombre>\" (N)), default Todos; onPick(categoryId, scope)"
  - "ExpenseList: scope-aware onPick (one -> setException, all -> assignName with the row's own id) and a role=status announcement line"
affects: [02-08 review sheet, 02-09 sort toggle, 02-10 group view]

actuals:
  tokens: 40000
  basis: touched
  tasks: 2
  commits: 2

plan_head_before: 52b2bab394fbecc81bc3224637f81d7c993e8150
plan_head_after: ef203167f0c2b23fe87e470943da05eadd9de4e1
commits: 2

tech-stack:
  added: []
  patterns:
    - "Scope is local useState inside the sheet and the sheet is keyed by the target row, so it resets without an effect"
    - "Announcement is state set in the pick handler and rendered in a persistent role=status node"

key-files:
  created:
    - src/ui/SegmentedControl.tsx
  modified:
    - src/features/expenses/CategorySheet.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/i18n/es.ts
    - src/features/expenses/CategorySheet.dom.test.tsx

key-decisions:
  - "Solo este always writes an exception, even when the chosen category equals the name rule (D-06; RESEARCH Pitfall 3 guard not adopted)"
  - "Todos passes the opened row's id to assignName so that row's own exception is cleared and it follows the rule again; other rows' exceptions stay"
  - "Without scopeCount the sheet shows no toggle and every pick reports 'all' (group view and review sheet reuse it)"

patterns-established:
  - "SegmentedControl: generic over the value type; call it as <SegmentedControl<Scope>> so inline option literals keep their union type"

requirements-completed: [CAT-03, CAT-04]

coverage:
  - id: D1
    description: "The tagging sheet from a movements row opens with 'Solo este | Todos \"<nombre>\" (N)' in a group named 'Aplicar a', Todos checked by default; Todos tags every unlocked row of the name and announces the choice"
    requirement: CAT-03
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#tags every row with Todos and pins one row with Solo este"
        status: pass
    human_judgment: false
  - id: D2
    description: "Solo este stores an exception for that row only, also when it equals the rule, and an exception beats the name rule on screen (pill 'solo este movimiento')"
    requirement: CAT-04
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#Solo este stores an exception even when it equals the rule"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#tags every row with Todos and pins one row with Solo este"
        status: pass
    human_judgment: false
  - id: D3
    description: "Todos removes the opened row's own exception and leaves other rows' exceptions"
    requirement: CAT-03
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#Todos puts the opener back on the rule and leaves other exceptions alone"
        status: pass
    human_judgment: false
  - id: D4
    description: "Solo este with Sin categoría stores the exception 'none' and the other rows keep the rule"
    requirement: CAT-03
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#Solo este with Sin categoría stores none and keeps the rule for the others"
        status: pass
    human_judgment: false
  - id: D5
    description: "N counts only rows that are not Tricount-locked and Todos never changes a locked row"
    requirement: CAT-03
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#counts only unlocked rows and never changes a Tricount-locked row"
        status: pass
    human_judgment: false
  - id: D6
    description: "A markup-like name renders as text in the Todos segment and its aria-label, with no img element; a sheet without scopeCount has no radio"
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#shows a markup-like name as text in the Todos segment"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#offers no scope toggle in a sheet opened without scopeCount"
        status: pass
    human_judgment: false
  - id: D7
    description: "A 60-character name clamps the sheet title to 2 lines and truncates the Todos segment with the full text in its aria-label, with no horizontal overflow at 375px"
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#clamps a 60-character name in the title and truncates the Todos segment"
        status: pass
    human_judgment: true
    rationale: "jsdom asserts the line-clamp-2 and truncate classes and the aria-label, but cannot measure layout, so the absence of horizontal overflow at 375px needs a viewport check"

# Metrics
duration: 6min
completed: 2026-12-30
status: complete
---

# Phase 02 Plan 06: Scope toggle for tagging Summary

**Radio-based "Solo este | Todos" scope toggle in the tagging sheet: Solo este pins one expense with an exception, Todos writes the name rule and puts the opened row back on it, each choice announced through a status line.**

## Performance

- **Duration:** about 6 min
- **Tasks:** 2 (1 tracer, 1 auto)
- **Files:** 1 created, 4 modified

## Accomplishments

- `SegmentedControl` (fieldset, sr-only legend, native radios with aria-label, truncating label span, focus ring through `has-[:focus-visible]`), ready for the sort and view toggles in 02-09 and 02-10.
- `CategorySheet` renders the toggle above the chips only when `scopeCount` is given; default Todos; the label reads `Todos "<nombre>" (N)`.
- `ExpenseList` handler: `'one'` calls `setException(token, target.id, id)` every time, `'all'` calls `assignName(token, target.nameKey, id, target.id)`, then sets the announcement and closes the sheet. The sheet is keyed by `target.id`.
- Spanish strings `scopeLegend`, `scopeOne`, `scopeAll`, `tagAnnouncement` in `src/i18n/es.ts`.
- Seven DOM cases cover both scopes end to end, clear-own-exception, always-write, explicit none, locked-row count, markup and long names, and the toggle-less sheet.

## Task Commits

1. **Task 1 (tracer): scope toggle from the sheet to storage** - `a2b51f2` (feat)
2. **Task 2: behavior cases for clear-own-exception, locked count, none, markup, long names** - `ef20316` (test)

Task 1's tracer verify (dom project, typecheck, lint) was re-run after the commit and passed, so expansion proceeded. Task 2's cases passed on first run against Task 1's implementation, so no production fix was needed.

## React effects

No `useEffect` or `useLayoutEffect` was added. The scope lives in `useState` inside `CategorySheet`, which `ExpenseList` renders only while a row is targeted and keys by row id, so it resets without an effect. The announcement is set in the pick handler. `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing.

## Deviations from Plan

None - plan executed exactly as written. (One typing detail: `SegmentedControl<Scope>` needs the explicit type argument in JSX, otherwise the inline option literals widen to `string`.)

## Flagged for review

- Edge CAT-03 (probe category "unclassified") stays unresolved, as the plan flagged; CAT-03 itself is covered by D1 to D5.
- The 375px no-overflow claim (D7) is a backstop that needs a viewport check.

## Verification

- `npx vitest run`: 365/365 pass (358 after Task 1).
- `npm run typecheck` and `npx biome check .`: clean.
- Acceptance greps: `Solo este` in es.ts 1, `type="radio"` 1, `role="status"` 1, `setException(token` 1, `scopeCount=` 1; no `dangerouslySetInnerHTML` in src.

## Known Stubs

None.

## Threat Flags

None. T-02-21 mitigated: names reach the DOM only as React text nodes and the aria-label attribute; the markup test asserts no img element.

## Next Phase Readiness

Ready for the next plan. 02-08 and 02-10 open the sheet without `scopeCount` and get 'all' on every pick.

## Self-Check: PASSED

- FOUND: src/ui/SegmentedControl.tsx
- FOUND commits a2b51f2, ef20316
