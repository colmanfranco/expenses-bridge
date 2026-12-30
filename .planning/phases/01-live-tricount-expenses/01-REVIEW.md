---
phase: 01-live-tricount-expenses
reviewed: 2026-12-30T00:00:00Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - src/App.dom.test.tsx
  - src/App.tsx
  - src/AppErrorBoundary.tsx
  - src/data/useSnapshot.ts
  - src/features/setup/ErrorScreen.tsx
  - src/i18n/es.ts
  - src/main.dom.test.tsx
  - src/main.tsx
  - src/state/appStore.ts
  - src/storage/browserStorage.ts
findings:
  critical: 0
  warning: 4
  info: 3
  total: 7
  necessity: 1
status: issues_found
---

# Phase 1: Code Review Report

**Reviewed:** 2026-12-30
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

I reviewed the ten files as they are on disk, after plans 01-08/01-09 and the two quick tasks (D-23 native Temporal, D-24 crash recovery). I also read `PasteBox.tsx`, `snapshotCache.ts`, `fetchSnapshot.ts`, `shared/clock.ts` and `shared/token.ts` to trace calls across boundaries.

There are no security problems. The storage wrapper, the token validation on rehydrate, and the same-origin fetch are sound. The Temporal gate in `main.tsx` is correct, because no statically imported module touches `Temporal` at top level.

The main concerns are all in the D-24 crash-recovery path:
- It does not cover every way a crash can happen.
- A background write can undo it.
- Its cache-clearing half has no test.

The rest are a prototype-chain lookup in `errorMessage`, a stale comment and one unreachable guard.

## Warnings

### WR-09: D-24 crash recovery misses a crashed tricount that is not the remembered one

**File:** `src/AppErrorBoundary.tsx:23-29`
**Issue:** `backToStart` deletes only the snapshot of `useAppStore.getState().activeToken`. A pasted token is held in `App`'s local `pendingToken` and is not remembered until its fetch succeeds (`useSnapshot.ts:25`). So the following sequence leaves the crashing snapshot in place:
1. The user taps "Cambiar". D-03 keeps the stored snapshot for tricount A.
2. The user pastes A again.
3. `useSnapshot` seeds `initialData` from that cached snapshot, so the first render shows the cached data.
4. If that render throws, `activeToken` is still `null`, because `setActiveToken` only runs after the fetch resolves, and the fetch never starts when the commit crashes.
5. The boundary shows the fallback, and `backToStart` finds no token to delete.
6. Pasting A again re-seeds from the same cached snapshot and crashes again. That is the loop D-24 was written to prevent.

**Fix:** Give the boundary the token that was being rendered. For example, add a non-persisted `viewedToken` to the store, set by `App` or `useSnapshot` to `pendingToken ?? activeToken`. `backToStart` would then delete `snapshotKey(viewedToken ?? activeToken)`. Alternatively, have `App` delete the key when it catches the crash, by passing the current token up through a ref.

### WR-10: D-24's `queryClient.clear()` path has no test, and removing it would not fail any test

**File:** `src/main.dom.test.tsx:52-85` (and `src/main.tsx:32`)
**Issue:** The crash test replaces `App` with `FlakyApp`, which throws before any query runs, so the query cache is empty when "Volver al inicio" is clicked. The test's assertions pass whether or not `onReset={() => queryClient.clear()}` exists:
- The paste box appears because the token is cleared.
- The snapshot key is gone because of `removeItem`.

The stated purpose of D-24 is that re-pasting the same link fetches fresh data. That behaviour is untested. `App.dom.test.tsx` has no crash case either.

**Fix:** Add a test where the real `App` loads data into the query cache, then a child throws. For example, mock `ExpenseList` to throw once. Then click "Volver al inicio", paste the same token and assert that `fetch` is called again and the stale data is not rendered. Without a test like that, deleting the `onReset` prop is undetectable.

### WR-11: An in-flight load can silently re-create the snapshot that crash recovery just deleted

**File:** `src/data/useSnapshot.ts:21-25`
**Issue:** `writeSnapshot` runs unconditionally after `fetchSnapshot` resolves, and only `setActiveToken` is guarded by `signal.aborted`. `fetchSnapshot` is not given the signal, so aborting the query does not cancel the request. Consider a crash that happens after the first commit, for example in a sort or interaction handler's re-render, while the background refresh for the remembered tricount is still in flight. The sequence is:
1. `backToStart` removes `eb:snap:<token>`.
2. `queryClient.clear()` aborts the query.
3. The request completes and the aborted `queryFn` still writes the snapshot back.
4. Reopening the same tricount then shows the data that crashed.

This silently undoes D-24 on a timing race. The same applies to a request that finishes after "Cambiar", but D-03 allows that one.

**Fix:** Check the abort before writing, and pass the signal through so the request is cancelled.
```ts
queryFn: async ({ signal }) => {
  const loadedToken = token as string;
  const snapshot = await fetchSnapshot(loadedToken, signal);
  if (signal.aborted) return snapshot;
  writeSnapshot(browserStorage, loadedToken, snapshot, nowMs());
  useAppStore.getState().setActiveToken(loadedToken);
  return snapshot;
},
```
The App tests currently note that jsdom's `AbortSignal` is not Node's, so the stubbed `fetch` must tolerate a `signal` option.

### WR-12: `errorMessage` looks up server-supplied codes on a plain object, so inherited keys leak through

**File:** `src/i18n/es.ts:4, 24-26`
**Issue:** `messages` is a plain object literal and `code` comes from the response body (`errorBodySchema`, parsed in `fetchSnapshot.ts:27-29`). For a code such as `"constructor"` or `"toString"`, `messages[code]` returns an inherited function, which is not nullish, so `?? fallback` is skipped. The function is then interpolated into `es.noData(...)` and `es.staleBanner(...)` and rendered as its source text. The server is same-origin and first-party, so the likelihood is low. Network-supplied strings still should not index a prototype-bearing object.
**Fix:**
```ts
export function errorMessage(code: string): string {
  return Object.hasOwn(messages, code) ? messages[code] : 'Ha ocurrido un error inesperado.';
}
```
Or declare `messages` as `Map<string, string>` or build it with a null prototype.

## Info

### IN-08: Stale polyfill comment left behind by the D-23 change

**File:** `shared/clock.ts:3` (outside the scoped list, but a direct consequence of the `main.tsx` change)
**Issue:** The comment says the browser gets Temporal "from src/main.tsx (native, or a lazily loaded polyfill)". D-23 removed the polyfill, and `main.tsx` now only checks for native `Temporal`.
**Fix:** Change it to "the browser must provide native Temporal (see the check in src/main.tsx)".

### IN-09: Unreachable `disabled={query.isFetching}` on the error-screen retry button

**File:** `src/App.tsx:47`
**Category:** necessity
**Issue:** The button is rendered only when `!query.data && query.error`. In `@tanstack/query-core`, `fetchState()` (`node_modules/@tanstack/query-core/build/modern/query.js:574-583`) resets `error` to `null` and `status` to `'pending'` whenever a fetch starts for a query with no data. So `query.error` set while `isFetching` is true cannot occur here, and a retry moves the screen to the loading branch at line 59. The guard also covers `fetchStatus: 'paused'`, so keeping it is defensible. This is a judgment call, not a proven defect.
**Fix:** Either drop the `disabled` and `disabled:opacity-50` classes, or keep it as defence against a future library change. No urgent action.

### IN-10: Test hygiene in `main.dom.test.tsx`: React roots are never unmounted

**File:** `src/main.dom.test.tsx:19-34`
**Issue:** `main.tsx` calls `createRoot(...).render(...)` at import time and no handle is exposed. Each test replaces `document.body.innerHTML` but never unmounts, so StrictMode roots, QueryClients and pending-forever `fetch` promises from earlier cases stay alive for the rest of the file. This is harmless today, but the cases are not isolated.
**Fix:** Unmount the root in `afterEach`, for example by exporting the root from `main.tsx` for tests, or by wrapping the call in an exported `boot(root)` function that the test can unmount.

---

_Reviewed: 2026-12-30_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
