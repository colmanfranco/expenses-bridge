---
phase: 01-live-tricount-expenses
verified: 2026-12-30T12:59:00Z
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
  - "package.json"
  - "scripts/check-bundle.ts"
  - "scripts/smoke.ts"
  - "server/config.ts"
  - "server/handler.ts"
  - "server/project.ts"
  - "server/session.ts"
  - "server/upstream.ts"
  - "shared/clock.ts"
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
  - "src/main.dom.test.tsx"
  - "src/main.tsx"
  - "src/state/appStore.ts"
  - "src/storage/browserStorage.ts"
  - "src/storage/snapshotCache.ts"
  - "vercel.json"
covered_digest: "v5:sha256:c4dce7a71731270e849b764bb2a92a79ac7a2ef1cc84481cb1bb8406bb13c2a7"
behavior_unverified: 0
overrides_applied: 2
overrides:
  - must_have: "Total equals the Tricount app to the cent"
    reason: "UAT test 2: the user compared the total with the Tricount app and accepted a 0.04 EUR gap as minimal. Cause: 31 entries were entered in ARS; the app total derives from currency conversion with different rounding, while the proxy sums the converted EUR amounts Tricount stores per entry. EUR-entered rows and allocations reconcile exactly."
    accepted_by: "user (01-UAT.md test 2)"
    accepted_at: "2026-12-30T11:59:37Z"
  - must_have: "Every failure state offers a way back to the paste box; the app never shows a dead end or a blank page"
    reason: "D-23 (user decision 2026-12-30, supersedes D-22): the browser must provide native Temporal and temporal-polyfill is removed. A browser without native Temporal sees a fixed Spanish update-your-browser screen with no button, because the paste box itself needs Temporal and no route back can exist. It is a Spanish screen, not a blank page."
    accepted_by: "user (01-CONTEXT.md D-23)"
    accepted_at: "2026-12-30T12:45:00Z"
re_verification:
  previous_status: human_needed
  previous_score: 6/6
  gaps_closed: []
  gaps_remaining: []
  regressions: []
decision_coverage:
  honored: 24
  total: 24
  not_honored: []
human_verification:
  - test: "On the deployed app, quickly re-run UAT test 8 now that G-01-8 is fixed. (a) In DevTools set Local Storage key eb:app to {\"state\":{\"activeToken\":\"tZZZZZZZZZ\"},\"version\":1}, remove any eb:snap:* entry for it, reload. (b) Optional: block site data for the site and reload."
    expected: "(a) A Spanish error with Actualizar and Cambiar; Cambiar returns to the paste box. (b) The paste box appears instead of a blank page."
    why_human: "UAT test 8 is recorded as 'issue' and was never re-observed by a person after the fix. The logic is covered by jsdom tests, but the look and feel of the new failure screens on a real browser is only visible to a human. The render-crash screen and the unsupported-browser screen cannot be provoked naturally on the deployed app and stay covered by tests only."
gaps: []
deferred: []
advisory:
  - finding: "WR-09: Volver al inicio deletes only the snapshot of the remembered token; a pasted token that was never remembered (Cambiar, then re-paste the same link, crash on the seeded render) can crash again from the same cached snapshot"
    category: other
    reason: "Raised by 01-REVIEW.md as a reasoning trace with no failing test. The fallback still shows Volver al inicio each time, so it is a loop, not a dead end. Resolve by tracking the viewed token for the boundary."
    evidence_status: "none provided"
  - finding: "WR-10: the queryClient.clear() half of D-24 has no test that would fail if the onReset prop were removed"
    category: other
    reason: "Test gap on a user decision, not a defect in the shipped behavior. Resolve with a test where real App data is cached, a child throws, and a re-paste triggers a fresh fetch."
    evidence_status: "none provided"
  - finding: "WR-11: a background load still in flight can re-create the snapshot that crash recovery just deleted (writeSnapshot runs even when the signal is aborted)"
    category: other
    reason: "Timing race in the D-24 path, reasoned from code in 01-REVIEW.md, not reproduced. Resolve by checking signal.aborted before writeSnapshot."
    evidence_status: "none provided"
  - finding: "WR-12: errorMessage indexes a plain object with a server-supplied code, so an inherited key such as 'constructor' would render a function's source"
    category: other
    reason: "Same-origin first-party server, low likelihood, no reproduction. Resolve with Object.hasOwn or a Map."
    evidence_status: "none provided"
---

# Phase 1: Live Tricount Expenses Verification Report

**Phase Goal:** As a member of our shared tricount, I want to paste the tricount link into the deployed app and see our expenses loaded live, so that I never export JSON by hand again and the totals I see match Tricount.
**Verified:** 2026-12-30T12:59:00Z
**Status:** human_needed
**Re-verification:** Yes. The previous report went stale because of two quick tasks after plan 01-09: 261230-j2e (D-23, native Temporal required, no polyfill) and 261230-j68 (D-24, crash recovery deletes the crashed snapshot and clears the query cache).
**Mode:** mvp (goal is a valid User Story)

The phase goal holds. Typecheck, lint, all 241 tests, the production build and the bundle secret scan pass on the project's pinned Node 26. The two quick tasks changed only the failure screens and the boot path; the proxy, domain and list code are untouched since the UAT-tested commit. UAT tests 1 to 7 passed on the deployed app. Test 8 (G-01-8) is closed in code and tests but has not been seen by a person since the fix, so the status stays `human_needed` for one quick manual look. Four code-review warnings (WR-09 to WR-12) are advisory. Privacy rules were observed: no env file or `.private/` content was opened and no real-data value is quoted.

Note on the environment: the shell default is Node 24, which has no native `Temporal`. On Node 24 the suite fails (77 tests) because the app now requires native Temporal (D-23); that is the intended contract, not a regression. All results below are from Node 26.15.1 (`.nvmrc` 26, `engines` 26.x).

## Re-verification Summary

| Item | Previous | Now | Notes |
|------|----------|-----|-------|
| Roadmap truths 1-5 | VERIFIED | VERIFIED (regression check) | Server, domain, list and expense UI files unchanged; same 241-test suite passes |
| G-01-8 closure (truth 6) | VERIFIED, with polyfill-failure screen (D-22) | VERIFIED, polyfill screen replaced by unsupported-browser screen (D-23) | See below |
| Production deployment | Not deployed (c014a84) | Code pushed; Vercel status `success` on 49fbfa5 | `gh api commits/49fbfa5/status` returned `Vercel: success`. Closes the old "deploy" human item |
| Review warnings WR-01 to WR-03 | Closed | Closed | New review: 0 critical, 4 warnings (WR-09 to WR-12), advisory |
| D-23, D-24 | Did not exist | Implemented in code | See Decision Coverage |

## Goal Achievement

### User Flow Coverage (MVP)

| Story step | Expected | Evidence | Status |
|------------|----------|----------|--------|
| Paste link into the deployed app | Link or bare token accepted, validated, remembered only after a successful load | `src/domain/token.ts`, `PasteBox.tsx`, `useSnapshot.ts` (setActiveToken only after a successful fetch); UAT 1 passed on the deployed app | VERIFIED |
| See expenses loaded live | Proxy returns a projected snapshot; list renders date, name, amount, payer | UAT 1, 3, 4 passed | VERIFIED |
| Never export JSON by hand | No manual step anywhere | No import/export path exists in the code | VERIFIED |
| Totals match Tricount | Cent-exact integer math; settle-ups and income never counted | UAT 2 passed with a 0.04 EUR gap the user accepted (ARS conversion rounding) | PASSED (override) |

### Observable Truths

| # | Truth (ROADMAP success criterion or UAT gap) | Status | Evidence |
|---|-----------------------------------|--------|----------|
| 1 | Paste a link or bare token, see expenses with date, name, amount and payer, sortable by date or amount; the next visit remembers the tricount | VERIFIED | UAT 1, 4, 7 on the deployed app. `appStore.ts` persists only a validated `activeToken`; `useSnapshot.ts` seeds from the cached snapshot. `App.dom.test.tsx` cases (a), (d), (e) pass |
| 2 | Total equals the Tricount app to the cent; settle-ups never count; income excluded with a visible count; entry count matches | PASSED (override) | Override: user accepted 0.04 EUR in UAT 2. Count match passed in UAT 3. `reconcile.real.test.ts` ran (0 skipped) in the 241 passing tests |
| 3 | Refresh and "last updated"; Spanish message on 422/429/down; last loaded expenses stay on screen | VERIFIED | `App.dom.test.tsx` 429-with-cache and 422-naming-TRICOUNT_USER_AGENT cases pass. UAT 5 and 7 passed |
| 4 | Token not on the allowlist rejected before reaching Tricount; no credential in bundle, response or localStorage | VERIFIED | `npm run check:bundle` re-run on a fresh build: `clean (3 files, 9 needles)`. `git diff d7b2c09 -- server api shared` is empty. UAT 6 passed |
| 5 | Cold start works from env credentials only; stale User-Agent fixed by one env var and a redeploy | VERIFIED | Server code unchanged since the UAT-tested build; UAT 5 drill passed on the deployed app |
| 6 | G-01-8: every failure state offers a way back to the paste box; the app never shows a dead end or a blank page | VERIFIED (one accepted exception) | See the G-01-8 table. The exception is the unsupported-browser screen under D-23, accepted as an override |

**Score:** 6/6 truths verified (5 roadmap criteria, one via the accepted ARS override, plus the G-01-8 truth). 0 behavior-unverified.

### G-01-8 Closure and the two quick tasks

| Failure state | Required behavior | Code evidence | Test evidence | Status |
|---------------|-------------------|---------------|---------------|--------|
| Remembered tricount fails to load, nothing cached | Error screen offers Cambiar next to Actualizar | `App.tsx` lines 30-52: both buttons, Cambiar calls the shared `change` handler (clears only the token and `pendingToken`) | `App.dom.test.tsx` "lets the user leave a remembered tricount that cannot load, keeping stored snapshots" | VERIFIED |
| Corrupt or hand-edited remembered token | Dropped on load; paste box opens with no request | `appStore.ts` `merge` keeps `activeToken` only when it is a string and passes `isValidToken`; handles `undefined` on first visit | `it.each` drop cases and "rehydrates empty storage on the first visit" | VERIFIED |
| Blocked or full browser storage | No blank page; a good load is not turned into an error | `browserStorage.ts` resolves `localStorage` inside each call with try/catch; `appStore.ts` and `useSnapshot.ts` both use it | "still loads a remembered token held in memory when storage is blocked", "shows the paste box and loads a pasted link when storage is blocked from the start", "shows the expenses when storage is full and Cambiar still leaves the tricount" | VERIFIED |
| Render crash (quick task j68, D-24) | Spanish fallback with a way back; deletes the crashed token's snapshot, clears the token and the query cache; other snapshots stay | `AppErrorBoundary.tsx` `backToStart`: `removeItem(snapshotKey(token))`, `setActiveToken(null)`, `onReset()`, `setState({failed:false})`; `main.tsx` passes `onReset={() => queryClient.clear()}`; fallback renders fixed `es.crashed` | `main.dom.test.tsx` crash case: alert text equals `es.crashed`, thrown message absent, paste box after click, `eb:app` no longer holds the token, crashed snapshot is `null`, the other tricount's snapshot is byte-identical | VERIFIED (cache-clearing half untested, see WR-10) |
| Browser without native Temporal (quick task j2e, D-23) | Fixed Spanish update-your-browser screen, never a blank page | `main.tsx`: `temporalReady = typeof globalThis.Temporal !== 'undefined'`, else `ErrorScreen` with `es.unsupportedBrowser` and no button | `main.dom.test.tsx`: with `Temporal` stubbed to `undefined`, the alert text equals `es.unsupportedBrowser`, no button, no paste box. The successful import also proves no static import touches Temporal at load time | PASSED (override D-23) |
| Boot with native Temporal | Paste box appears | Same gate | "boots to the paste box when Temporal is native" | VERIFIED |

Polyfill removal is complete: `grep -i polyfill` over `src server shared api scripts package.json package-lock.json vercel.json` matches only two stale comments (`src/main.tsx` is a descriptive D-23 comment, `shared/clock.ts:3` is the stale one, IN-08). `package.json` has no `temporal-polyfill`, and the build now emits a single JS chunk (`index-*.js`, 354 kB) with no separate polyfill chunk.

Inversion check (3 ways this could still be wrong):

1. A statically imported module touches `Temporal` at top level and blanks the page on an old browser before the check runs. Covered by the Temporal-undefined boot test, which imports `main.tsx` and gets the alert.
2. Crash recovery leaves the crashed data in place. Covered for the remembered token (test asserts the key is gone). Not covered for a pasted-but-never-remembered token (WR-09) or a load still in flight (WR-11); both reasoned, neither reproduced, so advisory.
3. Removing `onReset` would go unnoticed: true, the tests would still pass (WR-10). The code is present and wired today.

Disconfirmation pass:

- Partial: D-23 means an unsupported browser has no way back by design. User-accepted; recorded as an override.
- A test that passes without proving its claim: the D-24 crash test throws before any query runs, so the query cache is empty when "Volver al inicio" is pressed. It proves token and snapshot deletion, not cache clearing (WR-10).
- Error path without test: a crash that recurs right after "Volver al inicio", and the WR-09 and WR-11 sequences.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/storage/browserStorage.ts` | Non-throwing storage port | VERIFIED | Wired into `appStore.ts` and `useSnapshot.ts`; no other `localStorage` use in non-test `src` |
| `src/AppErrorBoundary.tsx` | Crash fallback with D-24 recovery | VERIFIED | Rendered by `main.tsx` with `onReset`; tested |
| `src/features/setup/ErrorScreen.tsx` | Fixed-copy alert, optional button | VERIFIED | Used by `main.tsx` and the boundary; button only when label and action are given |
| `src/main.tsx` | Native Temporal gate, boundary, query client | VERIFIED | No polyfill import |
| `src/state/appStore.ts` | Validated remembered token | VERIFIED | `merge` with `isValidToken` |
| `src/App.tsx` | Cambiar on the error screen | VERIFIED | Shared `change` handler |
| `src/i18n/es.ts` | `unsupportedBrowser`, `crashed`, `backToStart` | VERIFIED | Lines 61-65 |
| Earlier artifacts (`api/`, `server/*`, `shared/*`, `src/domain/*`, `src/features/expenses/*`, `PasteBox.tsx`, `useSnapshot.ts`, `fetchSnapshot.ts`, `snapshotCache.ts`, `vercel.json`, scripts) | As in the initial verification | VERIFIED | `git diff d7b2c09 -- server api shared` is empty |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `main.tsx` | `AppErrorBoundary` then `App` | JSX inside `QueryClientProvider` | WIRED | Boot test renders through it |
| `main.tsx` | `queryClient.clear()` | `onReset` prop | WIRED | Present; untested (WR-10) |
| `AppErrorBoundary.backToStart` | `snapshotKey` removal, `setActiveToken(null)` | direct calls | WIRED | Test asserts both |
| `App` error screen Cambiar | `change` | shared handler with Header | WIRED | |
| `appStore` / `useSnapshot` | `browserStorage` | `createJSONStorage(() => browserStorage)`, `readSnapshot(browserStorage, ...)` | WIRED | |
| `main.tsx` Temporal gate | `ErrorScreen` | `es.unsupportedBrowser` | WIRED | |

### Data-Flow Trace (Level 4)

Unchanged for `Header`, `ExpenseList` and `StaleBanner`: the data comes from `normalize(query.data)` from `/api/tricount`, confirmed live by UAT 1 and 3. The new screens render static copy by design.

### Behavioral Spot-Checks

All run on Node 26.15.1.

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Types | `npm run typecheck` | exit 0 | PASS |
| Lint | `npm run lint` | "Checked 62 files. No fixes applied." | PASS |
| Tests | `npx vitest run` | 17 files, 241 tests passed, 0 failed | PASS |
| Production build + secret scan | `npm run check:bundle` | built; `clean (3 files, 9 needles)` | PASS |
| Server code unchanged | `git diff --stat d7b2c09 -- server api shared` | empty | PASS |
| Deployment | `gh api repos/.../commits/49fbfa5/status` | `Vercel: success` | PASS |

Live proxy smoke was not re-run: no server file changed since UAT 1-7 exercised the deployed proxy.

### Probe Execution

No `probe-*.sh` files exist and none are declared by the plans. Skipped.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| DATA-01 | 01-02, 01-06, 01-08 | Paste link or token, validate, remember | SATISFIED | Validated on paste and on rehydrate; UAT 1, 7 |
| DATA-02 | 01-02, 01-03 | Live load via read-only proxy | SATISFIED | UAT 1 on the deployed app |
| DATA-03 | 01-02, 01-03 | Server-side allowlist | SATISFIED | Gate tests; server unchanged |
| DATA-04 | 01-04 | Server credentials, session reuse, one re-login | SATISFIED | Server unchanged; UAT 5 |
| DATA-05 | 01-02, 01-03 | Slim validated projection | SATISFIED | Server unchanged |
| DATA-06 | 01-04, 01-06, 01-08, 01-09 | Spanish error plus last data kept | SATISFIED | Plus never-blank failure screens |
| DATA-07 | 01-04 | User-Agent via env var | SATISFIED | UAT 5 drill passed |
| DATA-08 | 01-06 | Manual refresh and last-updated | SATISFIED | UAT 7 |
| DATA-09 | 01-07 | Only normal expenses count; income excluded with count | SATISFIED | UAT 1, 3 |
| DATA-10 | 01-07 | Cent-exact totals; dates from strings | SATISFIED with accepted 0.04 EUR gap | UAT 2; ARS rounding; see override |
| EXP-03 | 01-07 | Sort by date or amount | SATISFIED | UAT 4 |

All 11 IDs are mapped to Phase 1 in REQUIREMENTS.md (traceability table: Complete) and the 11 IDs in the ROADMAP phase header match them. No orphaned requirement.

### Decision Coverage

`check.decision-coverage-verify` reported 22 of 24 and listed D-23 and D-24 as not found. That is a false miss: the gate searches plans, summaries and phase commit subjects, and these two decisions were delivered by quick tasks under `.planning/quick/`. Checked by hand against the code: D-23 is in `src/main.tsx`, `src/i18n/es.ts` and `package.json` (polyfill gone); D-24 is in `src/AppErrorBoundary.tsx` and `src/main.tsx`. Counted as 24 of 24. Non-blocking gate, no status impact.

### Test Quality Audit

| Test File | Linked Req | Active | Skipped | Circular | Assertion Level | Verdict |
|-----------|-----------|--------|---------|----------|-----------------|---------|
| `src/main.dom.test.tsx` | DATA-06 | 3 | 0 | No | Behavioral (alert text, button presence, paste box, storage contents) | OK, D-24 cache clearing not exercised (WR-10) |
| `src/App.dom.test.tsx` | DATA-01, DATA-06 | all | 0 | No | Behavioral | OK |
| Earlier files (ledger, reconcile, server gate and proxy, header, list) | DATA-02..10, EXP-03 | all | 0 | No | Value and behavioral | OK |

**Disabled tests on requirements:** 0. **Circular patterns detected:** 0. **Insufficient assertions:** 0 blockers; one coverage gap noted as WR-10.

### Advisory (New Scope, Unevidenced)

New-scope findings from the fresh code review (`01-REVIEW.md`), none backed by a failing test and none on a criterion of the roadmap: reported, not blocking.

| # | Finding | Category | Why Advisory |
|---|---------|----------|--------------|
| 1 | WR-09: D-24 recovery misses a pasted, never-remembered token | other | reasoned trace, no failing test |
| 2 | WR-10: `queryClient.clear()` path untested | other | test gap, behavior present |
| 3 | WR-11: in-flight load can re-create the deleted snapshot | other | timing race reasoned from code, not reproduced |
| 4 | WR-12: `errorMessage` prototype-key lookup | other | low likelihood, same-origin server |

### Anti-Patterns Found

No `TBD`, `FIXME` or `XXX` markers in `src`, `server`, `shared`, `api` or `scripts`. No stubs or hardcoded-empty props in the new files.

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| `shared/clock.ts:3` | IN-08: comment still says the browser gets a lazily loaded polyfill | Info | Stale comment after D-23 |
| `src/domain/normalize.ts` | WR-04: `unknownStatusCount` message wording | Warning | Misleading header text only for an unseen status; none occurs in live data |
| `server/project.ts` | WR-05: items under an unexpected wrapper key skipped before the totals | Warning | Only if upstream adds a wrapper type |
| `server/handler.ts` | WR-06: projection exception logs no cause | Warning | Operability only |
| `scripts/register.ts` | WR-07: network failure leaves a misleading `# PENDING` file | Warning | One-time script |
| `src/domain/format.ts` | WR-08: always formats as EUR | Warning | Only a non-EUR tricount; this one is EUR |

None of these breaks a success criterion. They are triage items, not gaps.

### Human Verification Required

#### 1. Re-run UAT test 8 on the deployed app

**Test:** In DevTools set Local Storage `eb:app` to `{"state":{"activeToken":"tZZZZZZZZZ"},"version":1}` (a well-formed token not on the allowlist), remove any matching `eb:snap:*` entry, and reload. Optionally block site data for the site and reload.
**Expected:** A Spanish error with Actualizar and Cambiar; Cambiar returns to the paste box. With blocked storage, the paste box appears instead of a blank page.
**Why human:** UAT test 8 is recorded as `issue` and has not been observed by a person since the fix. The render-crash screen and the unsupported-browser screen cannot be provoked on the deployed app and are proven by tests only, which is accepted.

The old "deploy the gap fixes" item is closed: Vercel reports `success` for 49fbfa5, which contains every code change of the phase.

### Gaps Summary

No gaps. G-01-8 is closed in code and tests; D-23 replaced the D-22 polyfill-failure screen with an accepted no-button screen. Nothing regressed. Status is `human_needed` only because UAT test 8 was never re-seen on a real browser after the fix. Four advisory review warnings (WR-09 to WR-12) are worth a follow-up task, especially WR-09 and WR-11, which touch the D-24 recovery path, but they do not block the phase goal.

---

_Verified: 2026-12-30T12:59:00Z_
_Verifier: Claude (gsd-verifier)_
