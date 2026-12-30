---
phase: 01-live-tricount-expenses
verified: 2026-12-30T13:30:00Z
status: human_needed
score: 6/6 must-haves verified
covered_files:
  - ".planning/phases/01-live-tricount-expenses/01-01-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-01-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-02-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-02-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-03-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-03-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-04-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-04-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-05-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-05-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-06-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-06-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-07-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-07-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-08-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-08-SUMMARY.md"
  - ".planning/phases/01-live-tricount-expenses/01-09-PLAN.md"
  - ".planning/phases/01-live-tricount-expenses/01-09-SUMMARY.md"
  - "api/tricount.ts"
  - "scripts/check-bundle.ts"
  - "scripts/smoke.ts"
  - "server/config.ts"
  - "server/handler.ts"
  - "server/project.ts"
  - "server/session.ts"
  - "server/upstream.ts"
  - "shared/snapshot.ts"
  - "shared/token.ts"
  - "src/App.tsx"
  - "src/AppErrorBoundary.tsx"
  - "src/data/fetchSnapshot.ts"
  - "src/data/useSnapshot.ts"
  - "src/domain/format.ts"
  - "src/domain/list.ts"
  - "src/domain/money.ts"
  - "src/domain/normalize.ts"
  - "src/domain/token.ts"
  - "src/features/expenses/ExpenseList.tsx"
  - "src/features/expenses/ExpenseRow.tsx"
  - "src/features/expenses/Header.tsx"
  - "src/features/expenses/StaleBanner.tsx"
  - "src/features/setup/ErrorScreen.tsx"
  - "src/features/setup/PasteBox.tsx"
  - "src/i18n/es.ts"
  - "src/main.tsx"
  - "src/state/appStore.ts"
  - "src/storage/browserStorage.ts"
  - "src/storage/snapshotCache.ts"
  - "vercel.json"
covered_digest: "v5:sha256:86c33c5a9a36a1c38a1d20ba970648efc0aa658cdf1cb11db5bf826b20acc94f"
behavior_unverified: 0
overrides_applied: 1
overrides:
  - must_have: "Total equals the Tricount app to the cent"
    reason: "UAT test 2: the user compared the total with the Tricount app and accepted a 0.04 EUR gap as minimal. Cause: 31 entries were entered in ARS; the app total derives from currency conversion with different rounding, while the proxy sums the converted EUR amounts Tricount stores per entry. EUR-entered rows and allocations reconcile exactly."
    accepted_by: "user (01-UAT.md test 2)"
    accepted_at: "2026-12-30T11:59:37Z"
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed:
    - "G-01-8: every failure state offers a way back to the paste box; the app never shows a dead end or a blank page (UAT test 8, WR-01, WR-02, WR-03), except the D-22 Recargar-only polyfill screen"
  gaps_remaining: []
  regressions: []
decision_coverage:
  honored: 22
  total: 22
  not_honored: []
human_verification:
  - test: "Push the gap-closure commits (01-08, 01-09) and redeploy production. Production currently runs c014a84, which predates them. Confirm the Vercel build succeeds on Node 26.x."
    expected: "The deployed bundle contains the new Spanish failure copy ('Volver al inicio', 'Recargar', 'Algo ha fallado')."
    why_human: "Deploying cannot be observed from the repo. The fixes are in the working tree and in tests only."
  - test: "Quick look at the new failure screens on the redeployed app. (a) In DevTools set Local Storage key eb:app to a well-formed but unknown token such as {\"state\":{\"activeToken\":\"tZZZZZZZZZ\"},\"version\":1}, clear any eb:snap:* entry for it, reload. (b) Optional: block site data in the browser settings and reload."
    expected: "(a) A Spanish error with both Actualizar and Cambiar; Cambiar returns to the paste box. (b) The paste box (or the remembered tricount) appears instead of a blank page."
    why_human: "Real-browser look and feel of the new screens. The logic is covered by jsdom tests. The polyfill-failure and render-crash screens cannot be provoked naturally on the deployed app and are covered by tests only."
gaps: []
deferred: []
advisory: []
---

# Phase 1: Live Tricount Expenses Verification Report

**Phase Goal:** As a member of our shared tricount, I want to paste the tricount link into the deployed app and see our expenses loaded live, so that I never export JSON by hand again and the totals I see match Tricount.
**Verified:** 2026-12-30T13:30:00Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure (plans 01-08 and 01-09, gap G-01-8)
**Mode:** mvp (goal is a valid User Story)

G-01-8 is closed in code and tests. No regression was found: typecheck, lint, the full test run, the production build and the bundle secret scan all pass. The 7 UAT tests the user passed on the deployed app (1 to 7) are not listed again. The only remaining human work is deploying the gap fixes (production is still on c014a84) and a quick manual look at the new failure screens. Privacy rules were observed: nothing under `.private/` or any env file was opened, and no value from real data is quoted here.

## Re-verification Summary

| Item | Previous | Now | Notes |
|------|----------|-----|-------|
| Roadmap truths 1-5 | VERIFIED | VERIFIED (quick regression check) | No source file behind them changed except `App.tsx`, `useSnapshot.ts`, `appStore.ts`, `main.tsx`, `es.ts`; the 230 earlier tests still pass inside the 241 |
| Human items 1-7 | Outstanding | Passed by the user in UAT tests 1-7 | Item 2 passed with an accepted 0.04 EUR gap (override below) |
| G-01-8 (UAT test 8) | Not checked | VERIFIED in code and tests | See truth 6 |
| Review warnings WR-01, WR-02, WR-03 | Open | Closed by 01-08 and 01-09 | `01-REVIEW-DISPOSITION.md` was not updated (see Anti-Patterns) |

## Goal Achievement

### User Flow Coverage (MVP)

| Story step | Expected | Evidence | Status |
|------------|----------|----------|--------|
| Paste link into the deployed app | Link or bare token accepted, validated, remembered only after a successful load | `src/domain/token.ts`, `PasteBox.tsx`, `useSnapshot.ts`; UAT 1 passed on the deployed app | VERIFIED |
| See expenses loaded live | Proxy returns a projected snapshot; list renders date, name, amount, payer | UAT 1, 3, 4 passed on the deployed app | VERIFIED |
| Never export JSON by hand | No manual step anywhere | No import/export path exists | VERIFIED |
| Totals match Tricount | Cent-exact integer math, settle-ups and income never counted | UAT 2 passed with a 0.04 EUR gap the user accepted (ARS conversion rounding) | PASSED (override) |

### Observable Truths

| # | Truth (ROADMAP success criterion or UAT gap) | Status | Evidence |
|---|-----------------------------------|--------|----------|
| 1 | Paste a link or bare token, see expenses with date, name, amount and payer, sortable by date or amount; the next visit remembers the tricount | VERIFIED | Unchanged from the initial verification and confirmed by UAT 1, 4, 7 on the deployed app. `appStore` now also validates the remembered token on load (`merge` with `isValidToken`), which only drops corrupt values. |
| 2 | Total equals the Tricount app to the cent; settle-ups never count; income excluded with a visible count; entry count matches; nothing truncated | PASSED (override) | Override: user accepted a 0.04 EUR gap in UAT 2 (ARS conversion rounding), accepted_by user on 2026-12-30. Count match passed in UAT 3. Normalizer matches the independent capture computation (`reconcile.real.test.ts`, ran, 0 skipped). |
| 3 | Refresh button, "last updated", clear Spanish message on 422/429/down, last loaded expenses stay on screen | VERIFIED | Unchanged code path; `App.dom.test.tsx` cases for 429 with cached data and for 422 naming TRICOUNT_USER_AGENT still pass. UAT 5 and 7 passed. |
| 4 | Token not on the allowlist is rejected before reaching Tricount; no credential in the bundle, any response or localStorage | VERIFIED | `npm run check:bundle` re-run on the new build: `clean (4 files, 9 needles)`. Server files untouched by 01-08 and 01-09. UAT 6 passed. The new fallback screens render fixed `es.ts` copy and never the caught error text (test asserts the thrown message is absent). |
| 5 | After idle the function loads with only server env credentials; a stale User-Agent is fixed by one env var and a redeploy | VERIFIED | Server code untouched since the initial verification; UAT 5 drill passed on the deployed app. |
| 6 | G-01-8: every failure state offers a way back to the paste box; the app never shows a dead end or a blank page (D-22: the polyfill-failure screen offers Recargar only) | VERIFIED | See the G-01-8 table below. |

**Score:** 6/6 truths verified (5 roadmap criteria, 1 of them via the accepted override, plus the G-01-8 gap truth). 0 behavior-unverified.

### G-01-8 Closure (UAT test 8)

| Failure state | Required behavior | Code evidence | Test evidence | Status |
|---------------|-------------------|---------------|---------------|--------|
| WR-01: remembered tricount fails to load, nothing cached | Error screen offers Cambiar next to Actualizar; Cambiar returns to the paste box, clears only the token (D-03) | `App.tsx` lines 30-52: error-without-data branch renders both buttons; both Header and this button use one shared `change` handler (`setActiveToken(null)`, `setPendingToken(null)`) | `App.dom.test.tsx` "lets the user leave a remembered tricount that cannot load, keeping stored snapshots" | VERIFIED |
| WR-01: corrupt or hand-edited remembered token | Dropped on load; paste box opens with no request | `appStore.ts` persist `merge` keeps `activeToken` only if it is a string and passes `isValidToken`; handles `undefined` on first visit | `it.each` "drops a remembered token that is %s and opens on the paste box without a request" (bad text, too short, not a string) and "rehydrates empty storage on the first visit" | VERIFIED |
| WR-02: blocked browser storage (getter throws SecurityError) | No blank page; remembered token held in memory still loads; pasted link loads | `browserStorage.ts` resolves `localStorage` inside each call in try/catch (getItem returns null); `appStore` uses `createJSONStorage(() => browserStorage)`; `useSnapshot.ts` passes `browserStorage` to `readSnapshot` and `writeSnapshot`; no direct `localStorage` use remains in non-test `src` outside the port (grep) | "still loads a remembered token held in memory when storage is blocked", "shows the paste box and loads a pasted link when storage is blocked from the start" | VERIFIED |
| WR-02: full storage (setItem throws QuotaExceededError) | A load Tricount answered is not turned into an error; Cambiar still works | `setItem` and `removeItem` swallow errors in the port, so `writeSnapshot` and the `setActiveToken` call inside `queryFn` cannot reject a good load | "shows the expenses when storage is full and Cambiar still leaves the tricount" (asserts expenses visible, no "error inesperado", Cambiar returns to paste box) | VERIFIED |
| WR-02: unexpected render crash | Spanish fallback with a way back to the paste box, never the error text | `AppErrorBoundary.tsx` (class boundary around `App` inside `QueryClientProvider`); `backToStart` clears only the token and resets; fallback renders `es.crashed` and `es.backToStart` | `main.dom.test.tsx` "shows a Spanish fallback on a render crash and Volver al inicio returns to the paste box": asserts alert text, thrown message absent, paste box after click, token removed, `eb:snap:*` byte-identical | VERIFIED |
| WR-03: Temporal polyfill download fails (browsers without native Temporal) | Spanish screen with Recargar only (D-22); no auto reload (D-08) | `main.tsx` wraps `await import('temporal-polyfill/global')` in try/catch, sets `temporalReady = false`, renders `ErrorScreen` with `es.startupFailed` and `es.reload` that calls `window.location.reload()` on press only | "shows a Spanish reload screen, not a blank page, when the polyfill chunk fails to download": alert text, Recargar button present, no paste box | VERIFIED (D-22) |
| Boot with native Temporal | Unchanged; polyfill stays a lazy chunk | `typeof globalThis.Temporal === 'undefined'` gate unchanged; `npm run build` emits `dist/assets/global.esm-Dwk70wAn.js` as its own 56.6 kB chunk next to the 356 kB main chunk | "boots to the paste box when Temporal is native" | VERIFIED |

Inversion check (3 ways this could still be wrong):

1. A static import evaluating Temporal at module top level would blank the page before the try/catch runs. `main.dom.test.tsx` imports `main.tsx` with `Temporal` stubbed to `undefined`, and a successful import proves no statically imported module touches Temporal at load time.
2. A crash inside the boundary's own fallback, or a crash that repeats after "Volver al inicio". The fallback is a plain component with fixed strings. If the crash recurs with no remembered token, the boundary shows the fallback again instead of a blank page, so the screen is never blank.
3. A crash outside the boundary: `QueryClientProvider` and `StrictMode` sit above it and do not run app logic. The polyfill-failure branch renders `ErrorScreen` outside the boundary, which is intended (it has no Temporal-dependent content).

Disconfirmation pass (reported although the phase passes):

- Partial: D-22 means that on an old browser with a failed polyfill download the only route is reload. Accepted by the user and recorded in `01-CONTEXT.md`.
- A test that passes without proving its claim: `main.dom.test.tsx` stubs `Temporal` and mocks the polyfill module to throw, so it proves the catch path, not a real network failure or a real chunk 404. A real-browser look is not possible for this case on the deployed app and is left to the quick manual look in the human items (optional).
- Error path without test: a crash that recurs right after "Volver al inicio" (persistent bug) is not tested. The behavior is the same fallback again, which is not a blank page.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/storage/browserStorage.ts` | Non-throwing storage port | VERIFIED | 29 lines, used by `appStore.ts` and `useSnapshot.ts` |
| `src/AppErrorBoundary.tsx` | Render-crash fallback with back-to-start | VERIFIED | Imported and rendered by `main.tsx`; tested |
| `src/features/setup/ErrorScreen.tsx` | Fixed-copy alert plus one button | VERIFIED | Used by `main.tsx` and the boundary |
| `src/main.tsx` | Survives a failed polyfill | VERIFIED | try/catch, boundary, `ErrorScreen` fallback |
| `src/state/appStore.ts` | Validated remembered token | VERIFIED | `merge` with `isValidToken` |
| `src/App.tsx` | Cambiar on the error screen | VERIFIED | Shared `change` handler |
| `src/i18n/es.ts` | `startupFailed`, `reload`, `crashed`, `backToStart` | VERIFIED | Spanish copy present |
| Earlier artifacts (`api/tricount.ts`, `server/*`, `shared/*`, `src/domain/*`, `src/features/expenses/*`, `PasteBox.tsx`, `useSnapshot.ts`, `fetchSnapshot.ts`, `snapshotCache.ts`, `vercel.json`, scripts) | As in the initial verification | VERIFIED | Server, domain and expense UI files untouched by 01-08 and 01-09 |

`src/storage/snapshotCache.ts` is unchanged by design (01-08 key decision): storage errors are guarded at the port that is passed to it. This satisfies the gap's "getItem/removeItem not wrapped" item functionally, because every call site now passes `browserStorage`.

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `main.tsx` | `AppErrorBoundary` then `App` | JSX inside `QueryClientProvider` | WIRED | Boot test renders through it |
| `AppErrorBoundary.backToStart` | `appStore.setActiveToken(null)` | direct store call, then `setState({ failed: false })` | WIRED | Test asserts `eb:app` no longer holds the token and the snapshot key is intact |
| `App` error screen Cambiar | `change` | shared handler, same as Header | WIRED | |
| `appStore` / `useSnapshot` | `browserStorage` | `createJSONStorage(() => browserStorage)`, `readSnapshot(browserStorage, ...)` | WIRED | No other `localStorage` reference in non-test `src` |
| `main.tsx` catch | `ErrorScreen` reload | `window.location.reload()` on press | WIRED | |

### Data-Flow Trace (Level 4)

Unchanged for `Header`, `ExpenseList` and `StaleBanner` (data comes from `normalize(query.data)` from `/api/tricount`, confirmed live by UAT 1 and 3). The new screens render static copy by design.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Types | `npm run typecheck` (Node 26.15.1) | exit 0 | PASS |
| Lint | `npm run lint` | "Checked 62 files. No fixes applied." | PASS |
| Tests | `npx vitest run` | 17 files, 241 tests passed, 0 skipped (the real-data reconciliation ran) | PASS |
| Production build | `npm run build` | built; `global.esm-*.js` emitted as its own chunk (1 file) | PASS |
| No secrets in build | `npm run check:bundle` | `clean (4 files, 9 needles)` | PASS |
| Dependencies untouched | `git diff --quiet d7b2c09 -- package.json package-lock.json` | exit 0 | PASS |

Live proxy smoke was not re-run: no server file changed since the initial verification run, and UAT 1-7 exercised the deployed proxy.

### Probe Execution

No `probe-*.sh` files exist and none are declared by the plans. Skipped.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| DATA-01 | 01-02, 01-06, 01-08 | Paste link or token, validate, remember | SATISFIED | Token validated on paste and now on rehydrate; Cambiar from every failure screen; UAT 1, 7 |
| DATA-02 | 01-02, 01-03 | Live load via read-only proxy | SATISFIED | UAT 1 on the deployed app |
| DATA-03 | 01-02, 01-03 | Server-side allowlist | SATISFIED | Gate tests; unchanged |
| DATA-04 | 01-04 | Server credentials, session reuse, one re-login | SATISFIED | Unchanged |
| DATA-05 | 01-02, 01-03 | Slim validated projection | SATISFIED | Unchanged |
| DATA-06 | 01-04, 01-06, 01-08, 01-09 | Spanish error plus last data kept | SATISFIED | Plus the new never-blank failure screens |
| DATA-07 | 01-04 | User-Agent via env var | SATISFIED | UAT 5 drill passed |
| DATA-08 | 01-06 | Manual refresh and last-updated | SATISFIED | UAT 7 |
| DATA-09 | 01-07 | Only normal expenses count; income excluded with count | SATISFIED | UAT 1, 3 |
| DATA-10 | 01-07 | Cent-exact totals; dates from strings | SATISFIED with accepted 0.04 EUR gap vs the app | UAT 2; ARS conversion rounding; see override |
| EXP-03 | 01-07 | Sort by date or amount | SATISFIED | UAT 4 |

No orphaned requirement: the 11 IDs mapped to Phase 1 in REQUIREMENTS.md are exactly the 11 in the roadmap.

### Decision Coverage

All trackable CONTEXT.md decisions are honored (22 of 22), including the new D-22 (Recargar only on the polyfill-failure screen). Non-blocking gate.

### Test Quality Audit

| Test File | Linked Req | Active | Skipped | Circular | Assertion Level | Verdict |
|-----------|-----------|--------|---------|----------|-----------------|---------|
| `src/main.dom.test.tsx` | DATA-06 | 3 | 0 | No | Behavioral (alert text, button presence, paste box after click, storage contents) | OK |
| `src/App.dom.test.tsx` (new storage and remembered-token cases) | DATA-01, DATA-06 | 8 new | 0 | No | Behavioral | OK |
| Earlier files (ledger, reconcile, server gate and proxy, header, list) | DATA-02..10, EXP-03 | all | 0 (`skipIf` in `reconcile.real.test.ts` did not trigger) | No | Value and behavioral | OK |

**Disabled tests on requirements:** 0. **Circular patterns detected:** 0. **Insufficient assertions:** 0.

### Anti-Patterns Found

No `TBD`, `FIXME` or `XXX` markers in `src`, `server`, `shared`, `api` or `scripts`. No stubs or hardcoded-empty props in the new files.

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| `src/domain/normalize.ts` | WR-04: `unknownStatusCount` increments for rows that do not count, while the message says they count | Warning | Misleading header text for an unseen status on an income, transfer or foreign-currency row; no live row has such a status |
| `server/project.ts` | WR-05: items under a non-`RegistryEntry` key or non-object items skipped before the totals | Warning | Breaks "nothing silently left out" only if upstream adds a wrapper type |
| `server/handler.ts` | WR-06: projection exception maps to `UPSTREAM_UNAVAILABLE` with no cause logged | Warning | Operability only |
| `scripts/register.ts` | WR-07: network failure leaves a misleading `# PENDING` file | Warning | One-time script |
| `src/domain/format.ts` | WR-08: always formats as EUR | Warning | Wrong unit only for a non-EUR tricount; this one is EUR |
| various | IN-01 to IN-07 | Info | Hardening and cleanup |
| `.planning/phases/01-live-tricount-expenses/01-REVIEW-DISPOSITION.md` | WR-01, WR-02 and WR-03 are probably still marked `open` | Info | Bookkeeping: mark them resolved by 01-08 and 01-09 |

WR-04 to WR-08 are untouched by G-01-8, unchanged from the initial verification, and none breaks a success criterion. They are triage items, not gaps.

### Human Verification Required

Items 1 to 7 of the initial report were passed by the user in UAT tests 1 to 7 on the deployed app and are not outstanding. What remains is only this:

#### 1. Deploy the gap fixes

**Test:** Push the 01-08 and 01-09 commits and redeploy production (it currently runs c014a84). Confirm the Vercel build succeeds on Node 26.x.
**Expected:** The deployed bundle contains the new failure copy ("Volver al inicio", "Recargar", "Algo ha fallado").
**Why human:** Deploying is outside the repo.

#### 2. Quick manual look at the new failure screens

**Test:** On the redeployed app, in DevTools set Local Storage `eb:app` to `{"state":{"activeToken":"tZZZZZZZZZ"},"version":1}` (a well-formed token that is not on the allowlist), remove any matching `eb:snap:*` entry, and reload. Optionally block site data in the browser and reload.
**Expected:** A Spanish error with Actualizar and Cambiar; Cambiar returns to the paste box. With blocked storage, the paste box appears instead of a blank page.
**Why human:** Look and feel on a real browser. The polyfill-failure screen (old browsers, network failure only) and the render-crash screen cannot be provoked on the deployed app; they are proven by tests only, which is accepted.

### Gaps Summary

No gaps. G-01-8 is closed in code and tests, with D-22 as the single documented exception (Recargar only when the polyfill cannot download). Nothing regressed. The status is `human_needed` solely because the fixes are not deployed yet and the new screens have not been looked at by a person. Once those two items are done, the phase can be marked complete.

---

_Verified: 2026-12-30T13:30:00Z_
_Verifier: Claude (gsd-verifier)_
