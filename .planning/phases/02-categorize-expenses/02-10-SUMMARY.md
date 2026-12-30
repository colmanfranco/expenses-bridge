---
phase: 02-categorize-expenses
plan: 10
subsystem: ui
tags: [group-by-name, view-toggle, name-rules, segmented-control, tdd]
status: complete

requires:
  - phase: 02-categorize-expenses
    provides: "CategorizedRow, resolveNameLevel, displayLabel, CategoryPill, ExpenseRow, CategorySheet, SegmentedControl, filtered `visible` rows in ExpenseList (plans 02-02 to 02-09)"
provides:
  - "groupByName and NameGroup in src/domain/list.ts: one group per taggable name with count, total, resolved level and rows newest first"
  - "NameGroupList: flat group list with inline expansion and read-only pills in expanded rows"
  - "ExpenseList: 'Vista' segmented control (Movimientos | Por nombre), group tagging sheet without scope toggle, names summary, group empty states"
affects: [02-11, 02-12, 03 insights]

actuals:
  tokens: 50000
  basis: touched
  tasks: 2
  commits: 3

plan_head_before: 78f2f6571ddb33296716b32ee40e5adcfb07ad4d
plan_head_after: c94121730222b9041429b6f33a24494219bd14bd
commits: 3

tech-stack:
  added: []
  patterns:
    - "The group view is derived: groups = useMemo(groupByName(visible, nameLevel)); the list module takes the name-level resolver as a callback and stays free of tags"
    - "Group order: undecided (none or suggestion) block first, then the rest, each by total descending then Intl.Collator('es') on the label"

key-files:
  created:
    - src/features/expenses/NameGroupList.tsx
    - src/features/expenses/NameGroupList.dom.test.tsx
    - tests/domain/groupByName.test.ts
  modified:
    - src/domain/list.ts
    - src/features/expenses/ExpenseList.tsx
    - src/i18n/es.ts

key-decisions:
  - "Empty states in 'Por nombre': 'No hay gastos que etiquetar' is decided from the unfiltered rows (no expense row at all), 'Nada coincide' from the filtered groups, so a search that only matches an income row shows 'Nada coincide', not the no-taggable copy"
  - "The view toggle is plain useState and groups are derived with useMemo; no effect"

patterns-established:
  - "Group pill is a sibling button of the name button (never nested); a fully Tricount-locked group stays a span through CategoryPill"

requirements-completed: [EXP-04, EXP-02]

coverage:
  - id: D1
    description: "A full-width 'Vista' segmented control (Movimientos | Por nombre) switches to a flat group-by-name view with one item per taggable name, its count and total, and no income or settle-up items"
    requirement: EXP-04
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > shows each taggable name once, expands it read-only and tags the whole name"
        status: pass
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > leaves out income and settle-up rows (D-11)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Tapping a name expands its expenses inline with read-only pills; the group pill, a sibling button, opens the sheet without the scope toggle and writes the name rule, moving the name to the decided block"
    requirement: EXP-04
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > shows each taggable name once, expands it read-only and tags the whole name"
        status: pass
    human_judgment: false
  - id: D3
    description: "A SETTLED row counts in the group's count but not in its total (D-17); rows inside a group are newest first"
    requirement: EXP-04
    verification:
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > counts a SETTLED row but leaves it out of the total (D-17)"
        status: pass
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > orders the rows of a group newest first"
        status: pass
    human_judgment: false
  - id: D4
    description: "Group order: undecided names first, each block by total descending, ties by Intl.Collator('es') ('nu' before 'ñu' before 'z')"
    requirement: EXP-04
    verification:
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > orders ties inside a block with the Spanish collator: nu, ñu, z"
        status: pass
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > puts an undecided name with a smaller total before a decided one"
        status: pass
    human_judgment: false
  - id: D5
    description: "'BonArea' and 'Bonarea' form one group under the most frequent spelling; 'Nafta2' and 'Nafta' stay two groups; markup and emoji labels are kept and rendered as text"
    requirement: EXP-04
    verification:
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > groups spelling variants under the most frequent spelling and keeps Nafta2 apart"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > renders a markup label as text"
        status: pass
    human_judgment: false
  - id: D6
    description: "A name whose rows are all Tricount-locked shows the locked pill (not a button) and sorts as decided; a name with some locked rows keeps its name-level value"
    requirement: EXP-04
    verification:
      - kind: unit
        ref: "tests/domain/groupByName.test.ts#groupByName (EXP-04) > marks a name whose rows are all Tricount-locked as locked and sorts it as decided"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > shows a fully locked group with a pill that is not a button"
        status: pass
    human_judgment: false
  - id: D7
    description: "Search and filters apply to the group view and survive the view switch; the summary reads «{N} nombres · {total}»; no match shows 'Nada coincide con tu búsqueda' and a ledger with only income and settle-up rows shows 'No hay gastos que etiquetar en este tricount.'"
    requirement: EXP-02
    verification:
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > applies the search to the group view and keeps it when switching back"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > shows Nada coincide when the search leaves no group"
        status: pass
      - kind: automated_ui
        ref: "src/features/expenses/NameGroupList.dom.test.tsx#group by name view (EXP-04) > shows the no-taggable copy when the ledger only has income and settle-up rows"
        status: pass
    human_judgment: false
---

# Phase 2 Plan 10: Group by name Summary

**A 'Movimientos | Por nombre' toggle and a flat group-by-name view where each taggable name appears once with its count, total and pill, undecided names first in Spanish collation order, expands inline and is tagged from its row.**

## Performance

- **Duration:** about 20 min
- **Completed:** 2026-12-30
- **Tasks:** 2 (1 tracer, 1 TDD)
- **Files modified:** 6 (3 created, 3 modified)

## Accomplishments

- `groupByName` groups expense rows by `nameKey`, leaves out income and settle-up rows (D-11), counts SETTLED rows without adding their amount (D-17) and marks all-locked names as Tricount-locked (D-03).
- `NameGroupList` renders one item per name: expand button with `aria-expanded`, total, «{count} ×» and a sibling pill button; expanded rows are read-only.
- The group sheet has no scope toggle and always writes the name rule (D-06); the announcement matches the row flow.
- Search and filters stay in `ExpenseList` state and apply to both views; the names view hides the sort control and summarizes as «{N} nombres · {total}».
- Order: undecided block first, each block by total descending, ties by `Intl.Collator('es')`.

## Task Commits

1. **Task 1: Tracer, Por nombre view with expansion and group tagging** - `54c817d` (feat)
2. **Task 2 RED: failing order, locked and empty-state tests** - `573a8b9` (test)
3. **Task 2 GREEN: collator order and group empty states** - `c941217` (feat)

## Deviations from Plan

None - plan executed as written, with one clarification: `noTaggable` is decided from all rows (no expense row at all), `Nada coincide` from the filtered groups, so a search matching only an income row correctly reads 'Nada coincide'.

The plan's `<verify>` uses `--project node` / `--project dom` and `npm run lint`; the full `npx vitest run` and `npx biome check .` were used as the orchestrator instructed.

## Verification

- `npx vitest run`: 470 passed, 1 failed. The one failure is `src/features/expenses/Header.dom.test.tsx > shows the title and both member names`, caused by an uncommitted edit to `src/features/expenses/Header.tsx` in the working tree that is not part of this plan (it removes the member-names paragraph). I left that file alone and did not commit it. `npm run -s typecheck` is clean. `npx biome check .` reports only a warning about the unused `memberNames` parameter in that same uncommitted Header edit.
- Acceptance greps: `export function groupByName`, 'Por nombre', `aria-expanded`, `Intl.Collator('es')` and the noTaggable copy are present; no `dangerouslySetInnerHTML` in `src`.

## TDD Gate Compliance

Task 2: `test(02-10)` `573a8b9` failed on assertions (the collator order and the no-taggable copy), followed by `feat(02-10)` `c941217` green. Task 1 is a tracer and was committed as one `feat` with its tests.

## useEffect review

No `useEffect` or `useLayoutEffect` was added. `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing. The view toggle and group target are plain `useState`; `groups`, `known` and the summary are derived with `useMemo` or inline; the expanded set in `NameGroupList` is local state updated in the click handler.

## Issues Encountered

An uncommitted edit to `src/features/expenses/Header.tsx` appeared in the working tree during the run and breaks one Header test (see Verification). It is outside this plan.

## Known Stubs

None.

## Threat Flags

None. T-02-11 is mitigated: group labels and the sheet title render as React text nodes only; the markup-label tests in `groupByName` and `NameGroupList.dom.test.tsx` cover it, and `dangerouslySetInnerHTML` is absent from `src`.

## Next Phase Readiness

Ready for the next plans; the group view reads the filtered `visible` rows and writes name rules through `assignName`.

## Self-Check: PASSED

- Created files exist: NameGroupList.tsx, NameGroupList.dom.test.tsx, groupByName.test.ts.
- Commits `54c817d`, `573a8b9`, `c941217` are on HEAD.
