---
phase: 02-categorize-expenses
fixed_at: 2026-12-31T14:40:00Z
review_path: /Users/franco.colman/Workspace/expenses-bridge/.planning/phases/02-categorize-expenses/02-REVIEW.md
iteration: 1
findings_in_scope: 4
fixed: 3
skipped: 1
status: partial
---

# Phase 2: Code Review Fix Report

**Fixed at:** 2026-12-31T14:40:00Z
**Source review:** /Users/franco.colman/Workspace/expenses-bridge/.planning/phases/02-categorize-expenses/02-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 4
- Fixed: 3
- Skipped: 1

**Verification:** per-fix tests and the final `npx tsc --noEmit` (clean) and full `npx vitest run` (45 files passed, 2 skipped; 981 passed, 6 skipped) ran in an isolated worktree (node_modules symlinked from the main checkout). After fast-forwarding `main`, `npx tsc --noEmit` was re-run in the main checkout. Fixes were made on a temporary branch and fast-forwarded into `main`; the worktree and branch are removed.

## Fixed Issues

### WR-07: The refresh-cooldown hint stays on screen after the cooldown has ended

**Files modified:** `src/features/expenses/Header.tsx`, `src/features/expenses/Header.dom.test.tsx`
**Commit:** 189b559
**Applied fix:** A refused press now sets one `setTimeout` (in the press handler, not an effect) for the remaining cooldown time that clears `tooSoon`; the timer is cancelled on the next press. No `useEffect` added. New test advances 30 s without pressing and expects the hint gone. Status: fixed: requires human verification (timer/logic behavior).

### WR-09: The store validates the trimmed label but persists the raw one, so a caller that skips the form can make the whole token's tags fail to load

**Files modified:** `src/state/tagsStore.ts`, `src/state/tagsStore.dom.test.tsx`
**Commit:** 4996211
**Applied fix:** `createCategory` and `updateCategory` in the store now write `label.trim()`, the text that was validated. Two new tests (40 characters plus a trailing or leading space, then rehydrate and check nothing is quarantined) fail without the fix and pass with it.

### WR-10: A period or payer filter that no longer has an option stays active while its select shows the default

**Files modified:** `src/features/expenses/FilteredExpenses.tsx`, `src/features/expenses/FilterBar.dom.test.tsx`
**Commit:** 56b4c33
**Applied fix:** The derived `filters` in `FilteredExpenses` now also resets `payerName` (not in `memberNames`) and a `month:` period (not in `months`), alongside the existing category fallback. Two new tests rerender with a dropped month and a dropped member and assert the list is unfiltered; both fail without the fix. Status: fixed: requires human verification (filter logic).

## Skipped Issues

### WR-08: "Todos "<nombre>" (N)" counts rows that the rule will not change

**File:** `src/domain/categorize.ts:107-113`
**Reason:** Code context differs from review. Phase 02.1 removed per-expense exceptions from the resolver: `Source` is now `'tricount' | 'suggestion' | 'none'`, and `scopeCount` deliberately counts every expense row of the name, Tricount-stored ones included (D-02), because the write set of a category no expense of the name has yet is exactly all of them. The `row.source === 'exception'` case the finding describes no longer exists, so the suggested fix does not apply.
**Original issue:** The count included rows pinned by a per-expense exception that "Todos" would not change.

---

_Fixed: 2026-12-31T14:40:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
