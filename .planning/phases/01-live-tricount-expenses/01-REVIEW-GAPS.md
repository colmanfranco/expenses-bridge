---
phase: 01-live-tricount-expenses
reviewed: 2026-12-30T13:30:00Z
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
  warning: 1
  info: 4
  total: 5
  necessity: 0
status: issues_found
---

# Phase 1 (gap closure G-01-8, plans 01-08 and 01-09): Code Review Report

**Reviewed:** 2026-12-30T13:30:00Z
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

I read all 10 files in full, plus `src/storage/snapshotCache.ts`, `src/data/fetchSnapshot.ts`, `src/features/setup/PasteBox.tsx`, `shared/token.ts`, the zustand persist source (`node_modules/zustand/middleware.js`), D-22 in 01-CONTEXT.md and the 01-09 plan. I did not open `.private/` or any `.env*` file. Under Node 26, `npm run typecheck`, `npm run lint` and `npx vitest run` are clean: 241 tests pass in 17 files. I did not assess necessity separately (the diff adds no guard I could show to be unreachable), so `necessity` is 0.

**Prior findings from 01-REVIEW.md: all three are fixed.**
- **WR-01 (dead-end error screen): fixed.** The remembered-and-failed screen now has "Cambiar", wired to the same `change()` handler as the header. `appStore.merge` drops a persisted token that fails `isValidToken`. A non-object, a missing value and a first visit (`persistedState` undefined) all resolve to `null`. A corrupted JSON blob is handled by zustand's `toThenable` catch, so the state stays at its default. Tests cover the bad-token cases and the "Cambiar" path with another snapshot left intact.
- **WR-02 (unguarded storage): fixed.** `browserStorage` resolves `localStorage` inside each call and swallows throws on get, set and remove. Both `readSnapshot` (inside `useMemo` during render) and zustand `persist` now go through it. `setActiveToken` inside `queryFn` can no longer reject a good load. `AppErrorBoundary` is added at the top level. Tests cover blocked, full and blocked-from-start storage.
- **WR-03 (polyfill failure leaves a blank page): fixed.** The import is wrapped in try/catch, and the failure renders a fixed Spanish screen with "Recargar" and no error text. This matches D-22. The "static imports must not touch Temporal at top level" invariant is now enforced by `main.dom.test.tsx` test 1, which runs with the Temporal global undefined.

I found no Critical issues. One Warning: the boundary's recovery can loop for a crash caused by a stored snapshot (WR-01 below). The four Info items are minor.

## Warnings

### WR-01: "Volver al inicio" can loop forever when the crash is caused by the token's stored snapshot

**File:** `src/AppErrorBoundary.tsx:15-18`, `src/data/useSnapshot.ts:15,28-29`
**Issue:** `backToStart` clears only `activeToken`. Per D-03 and an explicit test assertion, the stored `eb:snap:<token>` is kept byte for byte. The data feeds the render in two places, and neither is reset:
- `useSnapshot` hands the stored snapshot to `useQuery` as `initialData`, so the cache is rendered first. A render that crashes on that data throws before the commit. The effect that starts the background refetch therefore never runs.
- The in-memory `QueryClient` (created once in `main.tsx`) also keeps the loaded query for the same key across the boundary reset.

If a snapshot passes `snapshotSchema` but crashes `normalize` or `ExpenseList`, the user presses "Volver al inicio", pastes the same link, and hits the same crash again. A fixed proxy or a fixed deploy cannot help, because the crashing cache is always rendered before any fresh data is fetched. The only escape is clearing site data in devtools. This is the exact "dead end" class that G-01-8 and D-22 ("every failure state offers a way back") target. A crash from data is also the most realistic way a render error reaches this boundary. The synthetic test only uses a mock `FlakyApp` that throws on a flag, so it does not exercise this path.

The boundary also cannot know which token crashed in the first-paste case: `activeToken` is still null, because `queryFn` has not run, and the pasted token lives in `App`'s state.

**Fix:** This needs a small design decision, because it conflicts with the "snapshots stay" wording of D-03 and the plan's test. D-03 is about "Cambiar", while this is crash recovery. Options:
1. In `backToStart`, drop the `eb:snap:*` entries (the cache is disposable per D-05) and clear the query cache. The boundary can take `queryClient` as a prop from `main.tsx`, or be wrapped by a small function component that calls `useQueryClient()`.
2. Keep the snapshots, but have the next mount after a crash ignore the cache: a module-level `skipCacheOnce` flag that `useSnapshot` checks, plus `queryClient.removeQueries({ queryKey: ['snapshot'] })`.

Either way, add a test where the stored snapshot itself makes a real child throw, then pressing the button and pasting the same token reaches fresh data.

## Info

### IN-01: The polyfill failure is swallowed with no trace

**File:** `src/main.tsx:28-30`
**Issue:** `catch { temporalReady = false; }` discards the error. The screen correctly never shows it (D-08), but nothing reaches the console either. A user who reports "No se pudo cargar la app" gives you nothing to diagnose. It could be a network failure, a stale chunk hash after a deploy, a blocked request, or a CSP rule.
**Fix:** `catch (error) { console.error('temporal-polyfill failed to load', error); temporalReady = false; }`. It stays off the UI, so the plan's prohibition still holds.

### IN-02: `writeSnapshot` now reports success even when the write failed

**File:** `src/storage/snapshotCache.ts:46-62` (caller `src/data/useSnapshot.ts:22`), `src/storage/browserStorage.ts:15-21`
**Issue:** `writeSnapshot` returns `false` when `port.setItem` throws. `browserStorage.setItem` now never throws, so for the only real port the function always returns `true`, even when the quota was exceeded and nothing was saved. The `try`/`catch` and the boolean contract are effectively dead for the browser. The caller ignores the return value today, so nothing breaks, but the contract is misleading. A future caller that shows "guardado" on `true` would be wrong.
**Fix:** Either let `browserStorage.setItem` return a success flag and have `writeSnapshot` use it, or drop the boolean from `writeSnapshot` and keep `try`/`catch` only for `JSON.stringify`.

### IN-03: The first-load screen has no way out if the request stalls

**File:** `src/App.tsx:59-65`, `src/data/fetchSnapshot.ts:14-22`
**Issue:** A remembered tricount with no stored snapshot shows "Cargando gastos…" with no buttons. `fetchSnapshot` has no client-side timeout. The proxy bounds each upstream call at 10 s, but a stalled connection between the phone and Vercel hangs until the browser gives up. Reloading does not help, because the remembered token and the same stall return. The error and header states all offer "Cambiar", but this state does not. It is not a failure state under D-22's wording, so it is Info.
**Fix:** Pass `AbortSignal.any([signal, AbortSignal.timeout(30_000)])` to `fetch` so a stall becomes `NETWORK_ERROR` and reaches the error screen that now has "Cambiar". Or render a "Cambiar" link on the loading screen too.

### IN-04: Test header comment overstates what the boot tests prove

**File:** `src/main.dom.test.tsx:15-17,50-54,56-86`
**Issue:** The comment says that "with no Temporal global, a successful import also proves no statically imported module touches Temporal at load time". Only test 1 stubs `Temporal` to undefined. Tests 2 and 3 run with Node 26's native Temporal, so they do not exercise the invariant. The path where the polyfill does download is not covered at all, although `main.tsx` has two non-trivial branches there. The comment also says test 2 boots "to the paste box when Temporal is native", which is true, but the headline reads as if all three enforce the hoisting rule. Test 3 also leaves each test's React root mounted after the test, because `#root` is replaced through `innerHTML` and nothing unmounts the old root. This is harmless today, but it is a leak between cases.
**Fix:** Scope the comment to test 1. Add a case that stubs `Temporal` to undefined with a mocked `temporal-polyfill/global` that defines it, and assert the paste box renders. Unmount the root in `afterEach`, for example by capturing it through a spy on `createRoot`.

---

_Reviewed: 2026-12-30T13:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
