---
phase: 01-live-tricount-expenses
verified: 2026-12-30T13:20:00Z
status: passed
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
  - "scripts/register.ts"
  - "scripts/smoke.ts"
  - "server/config.ts"
  - "server/handler.ts"
  - "server/project.ts"
  - "server/session.ts"
  - "server/upstream.ts"
  - "shared/clock.ts"
  - "shared/snapshot.ts"
  - "shared/token.ts"
  - "src/App.dom.test.tsx"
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
  - "tests/domain/ledger.test.ts"
  - "tests/i18n/es.test.ts"
  - "tests/scripts/pipeline.test.ts"
  - "tests/server/project.test.ts"
  - "vercel.json"
covered_digest: "v5:sha256:8a745740e3ddaadc5010a20d288c58764b4bd63fad7c8d7d5ec1a3a428955f6f"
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
  gaps_closed:
    - "Review warnings WR-09, WR-10, WR-11, WR-12 (advisory in the previous report) are fixed and covered by tests that fail when the fix is reverted"
    - "Review warnings WR-04, WR-05, WR-07 fixed; WR-07 extended by e23fec5 (a failed registration removes its own PENDING-only file)"
  gaps_remaining: []
  regressions: []
decision_coverage:
  honored: 24
  total: 24
  not_honored: []
human_verification:
  - test: "Redeploy production from current main (the review fixes 8c8935e to d01ff72 and e23fec5 are committed but not deployed), then re-run UAT test 8 on the deployed app. (a) In DevTools set Local Storage key eb:app to {\"state\":{\"activeToken\":\"tZZZZZZZZZ\"},\"version\":1}, remove any eb:snap:* entry for it, reload. (b) Optional: block site data for the site and reload."
    expected: "(a) A Spanish error with Actualizar and Cambiar; Cambiar returns to the paste box. (b) The paste box appears instead of a blank page."
    why_human: "UAT test 8 was recorded as 'issue' and plans 01-08/01-09 resolved it, but no person has seen the failure screens on a real browser since, and the code changed again afterwards (D-23, D-24, WR-09, WR-11). jsdom tests prove the logic; look and feel on a real browser, and any live check, needs the redeploy first."
  - test: "After the same redeploy, load the real tricount once and compare the header: movement count, 'Total gastado', and that no 'no se pudieron leer' or 'estado nuevo' warning appears."
    expected: "Same values accepted in UAT 2 and 3 (count equal to Tricount; total within the accepted 0.04 EUR); no new warning line."
    why_human: "WR-05 changed how the proxy counts the registry wrappers (server/project.ts). It is proven against the synthetic fixture and the stored real snapshot (which is projected output and does not exercise the new loop), not against a fresh real upstream payload. Only the deployed proxy sees real upstream data."
gaps: []
deferred: []
advisory: []
---

# Phase 1: Live Tricount Expenses Verification Report

**Phase Goal:** As a member of our shared tricount, I want to paste the tricount link into the deployed app and see our expenses loaded live, so that I never export JSON by hand again and the totals I see match Tricount.
**Verified:** 2026-12-30T13:20:00Z
**Status:** human_needed
**Re-verification:** Yes. The previous report (12:59) went stale after seven code-review fix commits (8c8935e, 575f155, bb6b78d, 66aed27, ba877d5, ef0ff2b, d01ff72) and the quick fix e23fec5.
**Mode:** mvp (goal is a valid User Story)

The phase goal holds. On Node 26.15.1: typecheck, lint, the full suite (18 files, 256 tests, 0 skipped, including the real-data reconciliation file) and the production build with the bundle secret scan all pass. The review fixes touched the D-24 crash-recovery path, the snapshot write path, the registry projection counters and the registration script. I read each diff and mutation-tested the three recovery fixes in a throwaway worktree: each test fails when its fix is reverted. No regression to G-01-8 or to the reconciliation identity was found. Status stays `human_needed` because none of these fixes is deployed and UAT test 8 has not been re-seen by a person since its resolution. Privacy rules were observed: no env file or `.private/` content was opened and no real-data value is quoted.

Environment note: the shell default is Node 24, which has no native `Temporal`; the suite fails there by design (D-23). All results below are from Node 26 (`.nvmrc` 26, `engines` 26.x).

## Re-verification Summary

| Item | Previous | Now | Notes |
|------|----------|-----|-------|
| Roadmap truths 1-5 | VERIFIED | VERIFIED (regression check) | Server code changed only in `server/project.ts` (WR-05), see below; domain change is WR-04 only |
| Truth 6 (G-01-8) | VERIFIED, one accepted exception | VERIFIED, same exception | Recovery paths re-checked after WR-09/10/11 |
| Review warnings WR-09 to WR-12 | Advisory | Fixed | Mutation-tested |
| Review warnings WR-04, WR-05, WR-07 | Open warnings | Fixed | Tests added |
| e23fec5 (user request) | n/a | Implemented | A failed registration deletes its own PENDING-only file |
| Deployment | Vercel `success` on 49fbfa5 | Fixes not deployed | Commits after 49fbfa5 are local to the repo state; a redeploy is needed for any live check |

## Goal Achievement

### User Flow Coverage (MVP)

| Story step | Expected | Evidence | Status |
|------------|----------|----------|--------|
| Paste link into the deployed app | Link or bare token accepted, validated, remembered only after a successful load | `PasteBox.tsx`, `src/domain/token.ts`; `useSnapshot.ts` calls `setActiveToken` only after a non-aborted successful fetch; UAT 1 passed on the deployed app | VERIFIED |
| See expenses loaded live | Proxy returns a projected snapshot; list renders date, name, amount, payer | UAT 1, 3, 4 passed; `App.dom.test.tsx` paste-to-UI cases pass | VERIFIED |
| Never export JSON by hand | No manual step anywhere | No import or export path exists in the code | VERIFIED |
| Totals match Tricount | Cent-exact integer math; settle-ups and income never counted | UAT 2 passed with a 0.04 EUR gap the user accepted (ARS conversion rounding) | PASSED (override) |

### Observable Truths

| # | Truth (ROADMAP success criterion or UAT gap) | Status | Evidence |
|---|-----------------------------------|--------|----------|
| 1 | Paste a link or bare token, see expenses with date, name, amount and payer, sortable by date or amount; the next visit remembers the tricount | VERIFIED | UAT 1, 4, 7. `useSnapshot.ts` seeds from the cached snapshot and remembers the token only after a successful, non-aborted load; `App.dom.test.tsx` passes (20 cases) |
| 2 | Total equals the Tricount app to the cent; settle-ups never count; income excluded with a visible count; entry count matches | PASSED (override) | Override: user accepted 0.04 EUR in UAT 2. Count match passed in UAT 3. `tests/domain/reconcile.real.test.ts` ran 4 tests, 0 skipped: total, count, `shown + hidden + dropped = totalUpstreamEntries`, near-midnight dates |
| 3 | Refresh and "last updated"; Spanish message on 422/429/down; last loaded expenses stay on screen | VERIFIED | `App.dom.test.tsx` 429-with-cache and 422-naming-TRICOUNT_USER_AGENT cases pass; WR-12 now also makes unknown or inherited codes fall back to the generic Spanish message (`tests/i18n/es.test.ts`). UAT 5 and 7 passed |
| 4 | Token not on the allowlist rejected before reaching Tricount; no credential in bundle, response or localStorage | VERIFIED | `npm run check:bundle` re-run on a fresh build: `clean (3 files, 9 needles)`. `tests/server/gate.test.ts`, `proxy.test.ts` pass. UAT 6 passed |
| 5 | Cold start works from env credentials only; stale User-Agent fixed by one env var and a redeploy | VERIFIED | `server/config.ts`, `session.ts`, `upstream.ts` unchanged since the UAT-tested build; UAT 5 drill passed on the deployed app |
| 6 | G-01-8: every failure state offers a way back to the paste box; the app never shows a dead end or a blank page | VERIFIED (one accepted exception) | See the G-01-8 table. The exception is the unsupported-browser screen under D-23, accepted as an override |

**Score:** 6/6 truths verified (5 roadmap criteria, one via the accepted ARS override, plus the G-01-8 truth). 0 behavior-unverified.

### G-01-8 recovery paths after the review fixes

| Failure state | Required behavior | Code evidence | Test evidence | Status |
|---------------|-------------------|---------------|---------------|--------|
| Remembered tricount fails to load, nothing cached | Error screen offers Cambiar next to Actualizar | `App.tsx` error branch renders both buttons; Cambiar calls `change` (clears `activeToken`, `viewedToken`, `pendingToken`; snapshots stay, D-03) | `App.dom.test.tsx` "lets the user leave a remembered tricount that cannot load" | VERIFIED |
| Corrupt or hand-edited remembered token | Dropped on load; paste box opens | `appStore.ts` `merge` validates with `isValidToken`; `viewedToken` is outside the persisted state | `it.each` drop cases | VERIFIED |
| Blocked or full browser storage | No blank page; a good load is not turned into an error | `browserStorage.ts` try/catch per call; both store and cache use it | Three storage-blocked and storage-full cases | VERIFIED |
| Render crash on the remembered tricount (D-24) | Fallback with a way back; deletes the snapshot, clears the token and the query cache; other snapshots stay | `AppErrorBoundary.backToStart` removes `eb:snap:` for `activeToken` and `viewedToken` (deduplicated via `Set`), clears both tokens, calls `onReset`; `main.tsx` passes `onReset={() => queryClient.clear()}` | `main.dom.test.tsx` crash case (token and snapshot gone, other tricount's snapshot byte-identical) | VERIFIED |
| Render crash on a pasted, never remembered tricount (WR-09) | Same recovery | `viewedToken` set in `App.submit`, cleared in `change` and in `backToStart`; not persisted | New test "crash recovery deletes the snapshot of a pasted tricount that was never remembered". Mutation: `new Set([activeToken])` makes it fail | VERIFIED |
| Query cache cleared on recovery (WR-10) | Re-pasting the same link shows no stale data | `onReset` wired in `main.tsx` | New test with the real `App` and a list that throws once. Mutation: removing `onReset` makes it fail | VERIFIED |
| Load in flight when the user leaves or recovery runs (WR-11) | An aborted load neither re-creates the deleted snapshot nor re-remembers the token | `fetchSnapshot(token, signal)` passes the signal to `fetch`; `queryFn` returns before `writeSnapshot` and `setActiveToken` when `signal.aborted` | New App test. Mutation: removing the guard makes it fail | VERIFIED |
| Browser without native Temporal (D-23) | Fixed Spanish update-your-browser screen, never a blank page | `main.tsx` `temporalReady` gate renders `ErrorScreen` with `es.unsupportedBrowser`, no button | `main.dom.test.tsx` Temporal-undefined case | PASSED (override D-23) |

Side effect of WR-11 worth knowing (documented in 01-REVIEW-FIX.md): a refresh that is aborted by Cambiar no longer refreshes that tricount's stored snapshot. The old snapshot stays, so nothing is lost and no dead end appears.

Inversion check (3 ways this could still be wrong):

1. The abort guard also fires on a legitimate load and the token is never remembered. Checked: the signal aborts only on query cancel or removal; the success path in `App.dom.test.tsx` (paste, load, reload shows the remembered tricount) still passes in the same file, and TanStack's StrictMode double mount applies to development only.
2. Counting every wrapper item in `total` (WR-05) breaks the reconciliation identity. Checked: the same loop increments `total` once per wrapper item and `dropped` for every item that does not become an entry, so `entries + dropped = total` holds by construction; `project.test.ts` asserts `dropped: 4, totalUpstreamEntries: 5` for a mixed payload and the synthetic snapshot still deep-equals the projection. Not run against a fresh real upstream payload (see human item 2).
3. The registration cleanup deletes a file that holds credentials. Checked: removal happens only after a failure and only when the file starts with `# PENDING` and contains no `TRICOUNT_DEVICE_TOKEN=`; a test confirms a file with credentials keeps the keep-it advice and a second run is refused.

Disconfirmation pass:

- Partial: D-23 means an unsupported browser has no way back by design (user-accepted override).
- A test that passes without proving its claim: none found among the new tests; WR-09, WR-10 and WR-11 tests each fail when their fix is reverted.
- Error path without test: if `fchmodSync` or the first `writeWhole` in `register.ts` throws, the file is empty, so it is not removed and a rerun says "keep that file" for it. Reasoned only, not reproduced; it needs a disk or permission fault and does not affect the app (Info, see below).

### Required Artifacts

`verify.artifacts` and `verify.key-links` were run on all nine plans. Plans 01-01 to 01-08 pass fully. Plan 01-09 reports `src/main.tsx` missing the pattern `<AppErrorBoundary>`: a false miss, because `main.tsx` now renders `<AppErrorBoundary onReset={...}>` (D-24 added the prop after the plan was written). The component is rendered and wired, confirmed by the boot tests.

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/AppErrorBoundary.tsx` | Crash fallback with D-24 recovery and WR-09 coverage | VERIFIED | Rendered by `main.tsx`; tested |
| `src/state/appStore.ts` | Validated remembered token plus non-persisted `viewedToken` | VERIFIED | `viewedToken` not in the persisted slice |
| `src/data/useSnapshot.ts`, `fetchSnapshot.ts` | Abort-aware load | VERIFIED | Signal reaches `fetch` and gates the writes |
| `server/project.ts` | Counts every wrapper item | VERIFIED | Unit-tested; synthetic parity holds |
| `src/domain/normalize.ts` | Unseen-status warning only on counting rows | VERIFIED | New ledger test |
| `src/i18n/es.ts` | `errorMessage` with `Object.hasOwn` | VERIFIED | New `tests/i18n/es.test.ts` |
| `scripts/register.ts` | Failure removes its PENDING-only file | VERIFIED | Four pipeline tests |
| Earlier artifacts | As in the initial verification | VERIFIED | `git diff d7b2c09 -- api shared` is empty; `server/` differs only by `project.ts` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `main.tsx` | `AppErrorBoundary` then `App` | JSX inside `QueryClientProvider` | WIRED | Boot tests render through it |
| `main.tsx` | `queryClient.clear()` | `onReset` | WIRED | Now tested (WR-10) |
| `AppErrorBoundary.backToStart` | `snapshotKey` removal for both tokens, `setActiveToken(null)`, `setViewedToken(null)` | direct calls | WIRED | Tests assert all three |
| `App.submit` / `App.change` | `viewedToken` | store actions | WIRED | |
| `useSnapshot.queryFn` | `fetchSnapshot` abort signal | `signal` argument | WIRED | |
| `App` error screen Cambiar | `change` | shared handler with Header | WIRED | |

### Data-Flow Trace (Level 4)

Unchanged for `Header`, `ExpenseList` and `StaleBanner`: data comes from `normalize(query.data)` from `/api/tricount`, confirmed live by UAT 1 and 3. The screens added for failure paths render static copy by design.

### Behavioral Spot-Checks

All run on Node 26.15.1.

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Types | `npm run typecheck` | exit 0 | PASS |
| Lint | `biome check src server shared api scripts tests` | "Checked 56 files. No fixes applied." | PASS |
| Tests | `npx vitest run` | 18 files, 256 tests passed, 0 failed, 0 skipped | PASS |
| Real-data reconciliation | `vitest run --reporter=verbose` (reconcile.real) | 4 passed, including shown + hidden + dropped = total | PASS |
| Production build + secret scan | `npm run check:bundle` | built; `clean (3 files, 9 needles)` | PASS |
| WR-10 test fails without the fix | remove `onReset` in a scratch worktree, run `main.dom.test.tsx` | 1 failed (the cache test) | PASS |
| WR-11 test fails without the fix | remove the `signal.aborted` guard, run `App.dom.test.tsx` | 1 failed (the new test) | PASS |
| WR-09 test fails without the fix | drop `viewedToken` from the deletion set, run `main.dom.test.tsx` | 1 failed (the new test) | PASS |
| Debt markers | grep `TBD\|FIXME\|XXX` over `src server shared api scripts` | none | PASS |

The scratch worktree was removed afterwards and the main checkout is unchanged. Live proxy smoke was not re-run: the proxy request path, auth and session code are untouched, and the only server change (`project.ts`) is covered by unit tests; see human item 2.

### Probe Execution

No `probe-*.sh` files exist and none are declared by the plans. Skipped.

### Requirements Coverage

Requirement IDs from the plan frontmatter (01-01 to 01-09) were cross-referenced against REQUIREMENTS.md. All 11 are marked complete there and mapped to Phase 1 in the traceability table; no orphaned requirement.

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| DATA-01 | 01-02, 01-06, 01-08 | Paste link or token, validate, remember | SATISFIED | Validated on paste and on rehydrate; UAT 1, 7 |
| DATA-02 | 01-02, 01-03 | Live load via read-only proxy | SATISFIED | UAT 1 on the deployed app |
| DATA-03 | 01-02, 01-03 | Server-side allowlist | SATISFIED | Gate tests |
| DATA-04 | 01-04 | Server credentials, session reuse, one re-login | SATISFIED | Server auth code unchanged; UAT 5 |
| DATA-05 | 01-02, 01-03 | Slim validated projection | SATISFIED | `project.ts` tests, now with the WR-05 counters |
| DATA-06 | 01-04, 01-06, 01-08, 01-09 | Spanish error plus last data kept | SATISFIED | Plus never-blank failure screens; WR-12 hardens the message lookup |
| DATA-07 | 01-04 | User-Agent via env var | SATISFIED | UAT 5 drill passed |
| DATA-08 | 01-06 | Manual refresh and last-updated | SATISFIED | UAT 7 |
| DATA-09 | 01-07 | Only normal expenses count; income excluded with count | SATISFIED | UAT 1, 3; WR-04 limits the unseen-status warning to counting rows |
| DATA-10 | 01-07 | Cent-exact totals; dates from strings | SATISFIED with accepted 0.04 EUR gap | UAT 2; override |
| EXP-03 | 01-07 | Sort by date or amount | SATISFIED | UAT 4 |

### Decision Coverage

`check.decision-coverage-verify` again reported 22 of 24, listing D-23 and D-24 as not found. This is a false miss: the gate searches plans, summaries and phase commit subjects, and those two decisions were delivered by quick tasks under `.planning/quick/`. Checked by hand against the code: D-23 in `src/main.tsx`, `src/i18n/es.ts`, `package.json` (polyfill gone); D-24 in `src/AppErrorBoundary.tsx` and `src/main.tsx`. Counted as 24 of 24. Non-blocking gate, no status impact.

### Test Quality Audit

| Test File | Linked Req | Active | Skipped | Circular | Assertion Level | Verdict |
|-----------|-----------|--------|---------|----------|-----------------|---------|
| `src/main.dom.test.tsx` | DATA-06 | 5 | 0 | No | Behavioral (alert text, paste box, storage contents, no stale list) | OK; mutation-checked |
| `src/App.dom.test.tsx` | DATA-01, DATA-06 | 20 | 0 | No | Behavioral | OK; mutation-checked |
| `tests/server/project.test.ts` | DATA-05, DATA-09 | all | 0 | No | Value (exact diagnostics) | OK |
| `tests/domain/ledger.test.ts` | DATA-09, DATA-10 | all | 0 | No | Value | OK |
| `tests/domain/reconcile.real.test.ts` | DATA-10 | 4 | 0 | No (expected values from the independent capture computation, D-18) | Value | OK |
| `tests/i18n/es.test.ts`, `tests/scripts/pipeline.test.ts` | DATA-06, tooling | all | 0 | No | Value | OK |

**Disabled tests on requirements:** 0. **Circular patterns detected:** 0. **Insufficient assertions:** 0.

### Advisory (New Scope, Unevidenced)

None. The four advisory items of the previous report (WR-09 to WR-12) are closed.

### Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| `shared/clock.ts:3` | IN-08: comment still mentions a lazily loaded polyfill | Info | Stale comment after D-23 (open in 01-REVIEW-DISPOSITION.md) |
| `scripts/register.ts` | Empty credentials file (a fault before the PENDING marker is written) is neither removed nor called incomplete on the next run | Info | One-time script, needs a disk or permission fault; reasoned, not reproduced |
| `server/handler.ts` | WR-06: projection exception logs no cause | Warning | Skipped by user decision 2026-12-30 |
| `src/domain/format.ts` | WR-08: always formats as EUR | Warning | Skipped by user decision 2026-12-30; this tricount is EUR |

None of these breaks a success criterion. WR-04, WR-05 and WR-07 from the previous table are fixed.

### Human Verification Required

#### 1. Redeploy, then re-run UAT test 8 on the deployed app

**Test:** Redeploy production from current main. In DevTools set Local Storage `eb:app` to `{"state":{"activeToken":"tZZZZZZZZZ"},"version":1}` (a well-formed token not on the allowlist), remove any matching `eb:snap:*` entry, and reload. Optionally block site data for the site and reload.
**Expected:** A Spanish error with Actualizar and Cambiar; Cambiar returns to the paste box. With blocked storage, the paste box appears instead of a blank page.
**Why human:** UAT test 8 was recorded as `issue` and resolved by plans 01-08 and 01-09, but nobody has seen the failure screens on a real browser since, and the code changed again afterwards. The fixes after 49fbfa5 are not deployed, so a live check needs the redeploy first. The render-crash screen and the unsupported-browser screen cannot be provoked on the deployed app and are proven by tests only, which is accepted.

#### 2. After the same redeploy, load the real tricount once

**Test:** Paste the real link and read the header.
**Expected:** The movement count equals Tricount's, "Total gastado" is within the accepted 0.04 EUR, and no "no se pudieron leer" or "estado nuevo" warning appears.
**Why human:** WR-05 changed how the proxy counts registry wrappers. It is verified against the synthetic fixture only; the stored real snapshot is already-projected output and does not run the new loop. A real upstream payload with an unexpected wrapper would now be counted as dropped and show a warning, which is the intended behavior but is only visible on real data.

### Gaps Summary

No gaps. G-01-8 stays closed after the later changes, and the reconciliation identity is intact. The status is `human_needed` only because the fixes are not deployed and UAT test 8 has not been re-observed on a real browser. The two earlier user-accepted overrides (0.04 EUR ARS rounding; D-23 update-your-browser screen without a way back) are carried forward unchanged.

---

_Verified: 2026-12-30T13:20:00Z_
_Verifier: Claude (gsd-verifier)_

## Human Verification Outcome (2026-12-30)

Both human items were confirmed by the user on the deployed app (commit a871e02, Vercel deployment success), so status moved from human_needed to passed:

1. UAT test 8 re-run: failure states offer a way back to the paste box. User: "already check test 8 and is ok". Recorded in 01-UAT.md (retest: pass).
2. Real tricount header after WR-05: movement count matches Tricount, total within the accepted 0.04 EUR, no "no se pudieron leer" or "estado nuevo" warning. User: "yes header looks right".
