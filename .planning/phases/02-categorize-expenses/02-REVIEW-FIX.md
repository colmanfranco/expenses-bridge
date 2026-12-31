---
phase: 02-categorize-expenses
fixed_at: 2026-12-31T15:20:00Z
review_path: /Users/franco.colman/Workspace/expenses-bridge/.planning/phases/02-categorize-expenses/02-REVIEW.md
iteration: 1
findings_in_scope: 7
fixed: 6
skipped: 1
status: partial
---

# Phase 2: Code Review Fix Report

**Fixed at:** 2026-12-31T15:20:00Z
**Source review:** /Users/franco.colman/Workspace/expenses-bridge/.planning/phases/02-categorize-expenses/02-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 7
- Fixed: 6
- Skipped: 1

WR-07, WR-08, WR-09 and WR-10 were handled by an earlier run on the same day (their commits and skip reason are carried over unchanged from that run). This run fixed IN-06, IN-07 and IN-08.

**Verification:** per-fix tests (`npx vitest run <file>`), then `npx tsc --noEmit` (clean), `npx biome check` (clean) and the full `npx vitest run` (45 files passed, 2 skipped; 984 passed, 6 skipped) ran in an isolated worktree (node_modules symlinked from the main checkout). Fixes were made on a temporary branch and fast-forwarded into `main`; `npx tsc --noEmit` was re-run in the main checkout afterwards (clean). The worktree and temp branch are removed.

## Fixed Issues

### WR-07: The refresh-cooldown hint stays on screen after the cooldown has ended

**Files modified:** `src/features/expenses/Header.tsx`, `src/features/expenses/Header.dom.test.tsx`
**Commit:** 189b559
**Applied fix:** (earlier run) A refused press now sets one `setTimeout` in the press handler (not an effect) for the remaining cooldown time that clears `tooSoon`; it is cancelled on the next press. New test advances 30 s without pressing and expects the hint gone. Status: fixed: requires human verification (timer/logic behavior).

### WR-09: The store validates the trimmed label but persists the raw one, so a caller that skips the form can make the whole token's tags fail to load

**Files modified:** `src/state/tagsStore.ts`, `src/state/tagsStore.dom.test.tsx`
**Commit:** 4996211
**Applied fix:** (earlier run) `createCategory` and `updateCategory` in the store now write `label.trim()`, the text that was validated. Two new tests (40 characters plus a trailing or leading space, then rehydrate) fail without the fix and pass with it.

### WR-10: A period or payer filter that no longer has an option stays active while its select shows the default

**Files modified:** `src/features/expenses/FilteredExpenses.tsx`, `src/features/expenses/FilterBar.dom.test.tsx`
**Commit:** 56b4c33
**Applied fix:** (earlier run) The derived `filters` in `FilteredExpenses` also resets `payerName` (not in `memberNames`) and a `month:` period (not in `months`). Two new tests fail without the fix. Status: fixed: requires human verification (filter logic).

### IN-06: `formatAge` hard-codes Spanish text and `updatedAt` throws where `formatAge` degrades

**Files modified:** `src/domain/format.ts`, `src/i18n/es.ts`, `src/App.tsx`, `tests/domain/format.test.ts`
**Commit:** abad659
**Applied fix:** `updatedAt` now returns `{ day: null, time: '--:--' }` when `isoToMs` gives NaN, instead of throwing a `RangeError` during `Header` render (it also reuses the parsed milliseconds). `formatAge` takes the "less than a minute" text as a third parameter `justNow`; the phrase now lives in `es.justNow` and `App.tsx` passes it, so the domain layer holds no UI string (same approach as the existing `es.ts`-avoidance note in `categories.ts`). The snapshot schema is unchanged. Tests: `formatAge` now asserts the injected text, plus new cases for an unparseable timestamp in `formatAge` and `updatedAt` (the latter failed before the fix). Status: fixed: requires human verification (degraded-value behavior; the Header then reads "Actualizado a las --:--" for a bad instant).

### IN-07: `FilteredExpenses` builds a full label map to read one set

**Files modified:** `src/features/expenses/FilteredExpenses.tsx`
**Commit:** 7a176c2
**Applied fix:** `known` is now `useMemo(() => knownCategoryIds(custom), [custom])`; the `resolveContext` import is dropped. Behavior-preserving refactor, covered by the existing `FilterBar.dom.test.tsx` (category deleted, dropped month and payer).

### IN-08: A repeated tag announcement is silent

**Files modified:** `src/features/expenses/ExpenseList.tsx`, `src/features/expenses/ExpenseList.dom.test.tsx`
**Commit:** 224c79b
**Applied fix:** Added an `announce` helper used by both `onPick` and `onCreate` handlers. It sets the message through a functional state update that appends an invisible zero-width space when the new text equals the previous one, and drops it when it does not, so the live region's DOM text changes on every repeat. No `useEffect` added. New test tags the same row with the same category twice ("Solo este") and asserts the two live-region texts differ; it failed before the fix. Status: fixed: requires human verification (screen-reader behavior is not testable in jsdom).

## Skipped Issues

### WR-08: "Todos "<nombre>" (N)" counts rows that the rule will not change

**File:** `src/domain/categorize.ts:107-113`
**Reason:** Code context differs from review. Phase 02.1 removed per-expense exceptions from the resolver: `Source` is now `'tricount' | 'suggestion' | 'none'`, and `scopeCount` deliberately counts every expense row of the name, Tricount-stored ones included (D-02), because the write set of a category no expense of the name has yet is exactly all of them. The `row.source === 'exception'` case the finding describes no longer exists, so the suggested fix does not apply.
**Original issue:** The count included rows pinned by a per-expense exception that "Todos" would not change.

---

_Fixed: 2026-12-31T15:20:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
