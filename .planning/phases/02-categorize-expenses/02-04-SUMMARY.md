---
phase: 02-categorize-expenses
plan: 04
subsystem: ui
tags: [react, dialog, bottom-sheet, zustand, tagging, accessibility]

requires:
  - phase: 02-categorize-expenses
    provides: "useTagsStore.assignName, CategoryPill looks, categorizeRows, [data-cat] palette and sheet-up keyframes (plans 02-02, 02-03)"
provides:
  - "Sheet: native <dialog> bottom sheet primitive (bottom, full and dialog variants, optional sticky footer)"
  - "Inline SVG icons: Close, Check, Plus, Lock, ChevronRight, ChevronDown"
  - "CategorySheet: 'Sin categoría' chip plus the 10 predefined chips, one tap applies"
  - "CategoryPill as a button with a source-stating accessible name; Tricount pills stay locked spans with a lock icon"
  - "ExpenseList wiring: pick writes a name rule through assignName"
affects: [02-06 scope toggle, 02-07 suggestions, 02-11 new categories, 02-10 categories screen]

actuals:
  tokens: 70000
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Native dialog opened from a stable (useCallback) ref callback whose cleanup closes it; no effect"
    - "A close event arriving while the dialog is open again is ignored (StrictMode re-attach)"
    - "Chips color through data-cat plus the literal class bg-(--cat)"

key-files:
  created:
    - src/ui/Sheet.tsx
    - src/ui/icons.tsx
    - src/features/expenses/CategorySheet.tsx
    - src/features/expenses/CategorySheet.dom.test.tsx
  modified:
    - src/features/expenses/CategoryPill.tsx
    - src/features/expenses/ExpenseRow.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/features/expenses/ExpenseList.dom.test.tsx
    - src/i18n/es.ts
    - src/test-setup.ts

key-decisions:
  - "Sheet's ref callback is memoized with useCallback([]): an inline callback would close and reopen the dialog on every render"
  - "Sheet ignores a close event that arrives while the dialog is open (the one queued by the ref cleanup before StrictMode re-attaches), so dev StrictMode does not auto-close the sheet"
  - "Pill hit area is py-2 -my-2 on the button so the 44px target does not grow the row"

patterns-established:
  - "Tagging UI writes only from event handlers (onPick); derived data stays in useMemo"

requirements-completed: [CAT-01, CAT-02, EXP-01]

coverage:
  - id: D1
    description: "Tapping the pill of a taggable row opens a sheet titled «Categoría de «nombre»» with 'Sin categoría' first and the 10 predefined categories in catalog order; one tap applies and closes"
    requirement: CAT-01
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#tags a name from a row, keeps it after a reload and applies it to a later expense"
        status: pass
    human_judgment: false
  - id: D2
    description: "A pick writes a name rule keyed by the normalized name: 'Lorem' and 'lorém ' share it, it survives a rehydrate and applies to a later 'LOREM' row; row order is unchanged"
    requirement: CAT-02
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#tags a name from a row, keeps it after a reload and applies it to a later expense"
        status: pass
    human_judgment: false
  - id: D3
    description: "'Sin categoría' writes an explicit 'none' rule and is shown as the current choice; the current category carries aria-pressed, a ring and a check"
    requirement: CAT-01
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#stores an explicit none, shows it as the current choice and keeps the order"
        status: pass
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#marks the current category in the sheet with aria-pressed, a ring and a check"
        status: pass
    human_judgment: false
  - id: D4
    description: "Locked Tricount pill is a span with a lock and no button; income and settle-up rows have no tagging control; the SETTLED row has one"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#offers no tagging control on locked, income and settle-up rows, and one on SETTLED"
        status: pass
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx#locks a Tricount-categorized row and says where the category comes from"
        status: pass
    human_judgment: false
  - id: D5
    description: "A markup-looking expense name renders as text in the row, the pill's accessible name and the sheet title, with no img element"
    requirement: EXP-01
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#renders a name that looks like markup as text and adds no img"
        status: pass
    human_judgment: false
  - id: D6
    description: "Sheet body scrolls inside max-h-[85dvh] overflow-y-auto and chip labels clamp to 2 lines"
    requirement: CAT-01
    verification:
      - kind: unit
        ref: "src/features/expenses/CategorySheet.dom.test.tsx#scrolls inside the viewport and clamps chip labels to two lines"
        status: pass
    human_judgment: false
  - id: D7
    description: "Native dialog traps focus, closes on Escape and backdrop tap, and returns focus to the pill on iPhone Safari"
    requirement: CAT-01
    verification: []
    human_judgment: true
    rationale: "jsdom does not implement showModal, focus trapping, Escape or focus return; the plan marks this a backstop check on a real phone"

duration: 9min
completed: 2026-12-30
status: complete
commits: 2
plan_head_before: 8cf9728f9116c64127fdc0177ae9d412e2d0c6aa
plan_head_after: 0fc08235ad03b0ec16bd2e95cc307e3432620206
---

# Phase 02 Plan 04: Tagging sheet Summary

**Tapping the pill of any taggable expense opens a native-dialog bottom sheet (Sin categoría plus the 10 predefined chips); one tap writes a name rule that colors every expense with that normalized name, also after a reload and on later snapshots.**

## Performance

- **Duration:** 9 min
- **Tasks:** 2
- **Files modified:** 10

## Accomplishments
- `Sheet` primitive on native `<dialog>` with bottom, full and dialog variants, close button (44px), backdrop tap and optional sticky footer; no new dependency.
- `CategorySheet` lists the explicit 'Sin categoría' chip (D-16) then the catalog in order, marks the current choice with `aria-pressed`, a black ring and a check, and applies on one tap.
- `CategoryPill` is a button (44px hit area via `py-2 -my-2`) named «{categoría}, {estado}. Cambiar categoría de {nombre}»; Tricount pills stay spans with a lock icon (D-03); income and settle-up rows get no control (D-11); SETTLED rows are taggable (D-17).
- `ExpenseList` keeps the target row in state and writes `assignName(token, nameKey, id)` only from the sheet's `onPick`.
- jsdom `HTMLDialogElement` shim in `src/test-setup.ts`.

## Task Commits

1. **Task 1: Tracer, tap a pill, pick a category, every expense with that name keeps it** - `693fa25` (feat)
2. **Task 2: explicit none, current choice, locked and non-taggable rows, markup name, overflow** - `0fc0823` (test; the behavior already existed from Task 1, so the cases passed on first run and no production fix was needed)

**Plan metadata:** committed separately (docs: complete plan)

## Files Created/Modified
- `src/ui/Sheet.tsx` - native dialog bottom sheet primitive
- `src/ui/icons.tsx` - inline 16px SVG icons
- `src/features/expenses/CategorySheet.tsx` - tagging sheet chips
- `src/features/expenses/CategoryPill.tsx` - button wrapper, lock icon, accessible name
- `src/features/expenses/ExpenseRow.tsx` - `onTag` prop
- `src/features/expenses/ExpenseList.tsx` - `target` state and sheet wiring
- `src/i18n/es.ts` - `close`, `sheetTitle`, `pillState`, `pillLabel`
- `src/test-setup.ts` - dialog shim
- `src/features/expenses/CategorySheet.dom.test.tsx` - tracer plus Task 2 cases
- `src/features/expenses/ExpenseList.dom.test.tsx` - locked-pill case now expects the lock icon

## useEffect review

No `useEffect` or `useLayoutEffect` added: `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` prints nothing. The dialog is opened from a memoized ref callback (an external DOM API, with cleanup) and all writes are in event handlers.

## Decisions Made
- Memoized the Sheet ref callback with `useCallback([])`; an inline one is re-run by React on every render and would close and reopen the dialog.
- The Sheet's `onClose` ignores a `close` event that fires while the dialog is open again. The project mounts under `StrictMode`, which detaches and re-attaches the ref in development; the queued `close` from the cleanup would otherwise dismiss the sheet immediately.
- Added `-my-2` with `py-2` on the pill button, as planned, so the row height does not change.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Existing 02-03 locked-pill test asserted no `aria-hidden` element in the row**
- **Found during:** Task 1
- **Issue:** The 02-03 test `locks a Tricount-categorized row...` expected no `[aria-hidden]` node, which only held while the lock icon did not exist; this plan adds it (D-03).
- **Fix:** Replaced the assertion with: the pill contains the lock svg and the row has no button.
- **Files modified:** `src/features/expenses/ExpenseList.dom.test.tsx`
- **Committed in:** `693fa25`

**2. [Rule 1 - Bug] Plan's reload sequence in the tracer test wipes the stored rule**
- **Found during:** Task 1
- **Issue:** `useTagsStore.setState({ byToken: {} })` goes through the persist middleware and overwrites `eb:tags` with the empty state, so `rehydrate()` found nothing.
- **Fix:** The test saves the stored blob first and writes it back after `setState`, before `rehydrate()`.
- **Files modified:** `src/features/expenses/CategorySheet.dom.test.tsx`
- **Committed in:** `693fa25`

**Total deviations:** 2 auto-fixed (both test-side). **Impact on plan:** none on production behavior.

## Issues Encountered
None. Under Node 26: `npx vitest run` (332 tests), `npm run typecheck` and `npx biome check .` are clean.

## Known Stubs
None.

## Threat Flags
None. T-02-19 is mitigated: names and labels render as React text nodes and attribute values, `dangerouslySetInnerHTML` is absent from `src`, and a DOM test with an `<img onerror>` name asserts no img element. No package was installed (T-02-SC).

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- 02-06 adds the scope toggle in place in `CategorySheet`; 02-07 adds suggestions at the `suggestion` source (the `pillState` map already covers it); 02-11 adds 'Nueva categoría'.
- Backstop: check focus trap, Escape, backdrop tap and focus return on a real iPhone Safari at the end-of-phase human check.

## Self-Check: PASSED
