---
phase: 01-live-tricount-expenses
fixed_at: 2026-12-30T14:20:00Z
review_path: /Users/franco.colman/Workspace/expenses-bridge/.planning/phases/01-live-tricount-expenses/01-REVIEW.md
iteration: 1
findings_in_scope: 7
fixed: 7
skipped: 0
status: all_fixed
---

# Phase 1: Code Review Fix Report

**Fixed at:** 2026-12-30T14:20:00Z
**Source review:** /Users/franco.colman/Workspace/expenses-bridge/.planning/phases/01-live-tricount-expenses/01-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 7 (WR-09 to WR-12 from REVIEW.md, WR-04, WR-05 and WR-07 carried from earlier passes)
- Fixed: 7
- Skipped: 0

Verification: each fix ran Tier 1 (re-read), Tier 2 (`npm run typecheck`, `biome check .`) and the affected tests in an isolated git worktree, with the main checkout's `node_modules` symlinked in and unlinked before teardown. Node 26 was used. After the last fix the full suite (`vitest run`) gave 250 passed, 4 skipped. The tests for WR-09, WR-10, WR-11 and WR-12 were checked to fail when their fix is reverted. The worktree was fast-forwarded into `main`, removed and its temporary branch deleted. These gates ran in the worktree, not the main checkout. They were not re-run in the main checkout after the fast-forward.

Out of scope for `critical_warning` and left open in REVIEW.md: IN-08, IN-09 (necessity), IN-10.

## Fixed Issues

### WR-09: D-24 crash recovery misses a crashed tricount that is not the remembered one

**Files modified:** `src/state/appStore.ts`, `src/App.tsx`, `src/AppErrorBoundary.tsx`, `src/main.dom.test.tsx`
**Commit:** 8c8935e
**Status:** fixed: requires human verification
**Applied fix:** Added a non-persisted `viewedToken` to the store. `App` sets it when a link is pasted and clears it on "Cambiar". `backToStart` now deletes the snapshots of both `activeToken` and `viewedToken`, then clears both. Added a boot test where a pasted, never remembered tricount crashes and its snapshot is deleted.

### WR-10: D-24's `queryClient.clear()` path has no test, and removing it would not fail any test

**Files modified:** `src/main.dom.test.tsx`
**Commit:** bb6b78d
**Applied fix:** Added a test that runs the real `App` and loads data into the query cache. A mocked `ExpenseList` then throws once. The test clicks "Volver al inicio", pastes the same link and asserts that no stale list renders and the loading state shows. Removing `onReset` from `main.tsx` makes it fail.

### WR-11: An in-flight load can silently re-create the snapshot that crash recovery just deleted

**Files modified:** `src/data/fetchSnapshot.ts`, `src/data/useSnapshot.ts`, `src/App.dom.test.tsx`
**Commit:** 575f155
**Status:** fixed: requires human verification
**Applied fix:** `fetchSnapshot` takes an optional `AbortSignal` and passes it to `fetch`. `queryFn` returns early, before `writeSnapshot` and `setActiveToken`, when the signal is aborted. Added an App test where the load finishes after "Cambiar" and the snapshot key is not re-created. Note that a load aborted by "Cambiar" no longer refreshes that tricount's stored snapshot, which matches the fix the review suggested.

### WR-12: `errorMessage` looks up server-supplied codes on a plain object, so inherited keys leak through

**Files modified:** `src/i18n/es.ts`, `tests/i18n/es.test.ts` (new)
**Commit:** 66aed27
**Applied fix:** `errorMessage` uses `Object.hasOwn(messages, code)` before indexing. Added a new test file covering known codes, unknown codes, and `constructor`, `toString`, `__proto__` and `hasOwnProperty`.

### WR-04: The "estado nuevo ... sí cuenta en el total" warning also counts rows that do not count

**Files modified:** `src/domain/normalize.ts`, `tests/domain/ledger.test.ts`
**Commit:** ba877d5
**Status:** fixed: requires human verification
**Applied fix:** `unknownStatusCount` now increments only when `counts` is true. Added a test with unseen-status INCOME, BALANCE, unknown-kind and foreign-currency rows, which must not raise the warning.

### WR-05: Upstream entries under a non-`RegistryEntry` key, or with a non-object value, vanish without being counted

**Files modified:** `server/project.ts`, `tests/server/project.test.ts`
**Commit:** ef0ff2b
**Status:** fixed: requires human verification
**Applied fix:** The `all_registry_entry` loop now counts every wrapper item in `total`. Non-object wrappers, keys other than `RegistryEntry`, and non-object values are counted in `dropped`. Added a test with an unrecognized key, a malformed value, a string wrapper and `null`. The synthetic snapshot still deep-equals the projection.

### WR-07: Registration that fails on a network error or timeout leaves a misleading PENDING file

**Files modified:** `scripts/register.ts`, `tests/scripts/pipeline.test.ts`
**Commit:** d01ff72
**Applied fix:** Any error after the file is created that was not already advised now logs the reason and "Next step: delete {outPath} and run the registration again." In the EEXIST branch, a file holding only the `# PENDING` marker and no `TRICOUNT_DEVICE_TOKEN=` is reported as an incomplete registration that can be deleted. A file with credentials keeps the keep-it advice. Added tests for both branches.

---

_Fixed: 2026-12-30T14:20:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
