---
phase: 01-live-tricount-expenses
verified: 2026-12-30T12:45:00Z
status: human_needed
score: 5/5 must-haves verified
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
  - "src/features/setup/PasteBox.tsx"
  - "src/main.tsx"
  - "src/state/appStore.ts"
  - "src/storage/snapshotCache.ts"
  - "vercel.json"
covered_digest: "v5:sha256:582546bb4ec0dc5e532e9829cba64f7f1b3ae3214faa0d3179050d779a01a645"
behavior_unverified: 0
overrides_applied: 0
decision_coverage:
  honored: 21
  total: 21
  not_honored: []
human_verification:
  - test: "Redeploy production from the current main (the deployed frontend bundle predates plan 01-07), then open https://expenses-bridge.vercel.app on a phone and paste the sharing link"
    expected: "Header shows 'Total gastado ...', 'N movimientos' and, when present, 'N ingresos excluidos'; month headers and the Fecha/Importe sort toggle are present. Also confirm the Vercel build succeeds on Node 26.x (engines.node = 26.x)."
    why_human: "The live bundle (assets/index-DDxpsEWU.js) contains 'Cambiar' and the stale-banner strings but none of 'Total gastado', 'Importe' or 'ingresos excluidos'; the local build has all of them. Redeploy and the Node 26 build on Vercel cannot be observed from the repo."
  - test: "Compare 'Total gastado' with the Tricount app's total for the same tricount"
    expected: "Equal to the cent"
    why_human: "The reference total exists only in the Tricount app. Automated proof is the normalizer vs the independent capture computation (reconcile.real.test.ts, 4 tests, ran and passed); the user chose option-active but never stated the app total matched."
  - test: "Compare the movement count in the header with the entry count the Tricount app shows"
    expected: "Equal (958 rows upstream, none hidden, none dropped at capture time)"
    why_human: "No app-side count was ever reported; truncation was ruled out only by null pagination links, a non-round count and the earliest date."
  - test: "On a phone, check month headers (e.g. 'diciembre 2026 · 1.234,50 €'), the Fecha/Importe toggles, and that rows read without horizontal scrolling"
    expected: "Month name without 'de', es-ES grouping with a euro sign, no horizontal scroll"
    why_human: "Visual layout and phone readability."
  - test: "Set TRICOUNT_USER_AGENT to a bogus value in Vercel, redeploy, reload the app, then remove it and redeploy"
    expected: "Spanish message naming TRICOUNT_USER_AGENT with the last loaded expenses still on screen; after reverting, data loads again with no code change"
    why_human: "Needs a real redeploy against the real upstream (success criterion 5). Unit tests prove the env var is sent on every upstream call and that a 422 maps to UPSTREAM_CLIENT_OUTDATED."
  - test: "Open DevTools on the deployed app (Network, Application > Local Storage, Sources) while loading"
    expected: "No app UUID, device token or session token in any response, localStorage key (eb:app, eb:snap:*) or script"
    why_human: "Machine evidence is strong (check:bundle with 9 needles incl. real credentials, proxy leak tests, a localStorage test), but a real-browser inspection was an explicit plan check and is not recorded."
  - test: "Reload, press Actualizar twice, press Cambiar, paste again"
    expected: "Reload shows the remembered tricount at once; second Actualizar is blocked for 30 s; Cambiar returns to the paste box"
    why_human: "Perceived speed and flow on a real device. jsdom tests cover the logic."
gaps: []
deferred: []
advisory: []
---

# Phase 1: Live Tricount Expenses Verification Report

**Phase Goal:** As a member of our shared tricount, I want to paste the tricount link into the deployed app and see our expenses loaded live, so that I never export JSON by hand again and the totals I see match Tricount.
**Verified:** 2026-12-30T12:45:00Z
**Status:** human_needed
**Re-verification:** No, initial verification
**Mode:** mvp (goal is a valid User Story)

No blocking gap was found in the code. The 5 roadmap success criteria hold in the repository, and the live proxy passes its smoke matrix today. Status is `human_needed` for two reasons: the deployed frontend is older than the repo (redeploy first), and the checks that need the Tricount app or a real phone were never run. All privacy rules were observed. Nothing under `.private/` or any env file was opened, and no value from real data is quoted here.

## Goal Achievement

### User Flow Coverage (MVP)

| Story step | Expected | Evidence | Status |
|------------|----------|----------|--------|
| Paste link into the deployed app | Link or bare token accepted, validated, remembered only after a successful load | `src/domain/token.ts` (host and pattern check, case preserved), `src/features/setup/PasteBox.tsx`, `useSnapshot.ts` writes `activeToken` inside `queryFn` after `fetchSnapshot` succeeds; App tests (a), (c), (e), (f) | VERIFIED in code, deployed copy stale |
| See expenses loaded live | `GET /api/tricount?token=` returns a projected snapshot; list renders date, name, amount, payer | `server/handler.ts`, `server/project.ts`, `ExpenseRow.tsx`; live smoke 200 with 958 entries, 239 224 bytes | VERIFIED (proxy live); list UI not yet on prod |
| Never export JSON by hand | No manual step anywhere | No import/export path exists; data comes only from the proxy | VERIFIED |
| Totals match Tricount | Cent-exact integer math, settle-ups and income never counted | `normalize.ts`, `money.ts`; normalizer equals the independent capture computation on the real snapshot | VERIFIED vs capture; vs the app is a human check |

### Observable Truths

| # | Truth (ROADMAP success criterion) | Status | Evidence |
|---|-----------------------------------|--------|----------|
| 1 | Paste `https://tricount.com/t...` link or bare token, see expenses with date, name, amount and payer, sortable by date or amount; the next visit remembers the tricount | VERIFIED (code) | `parseTricountInput` accepts bare token and tricount.com / www.tricount.com links (language prefix, trailing slash, query and hash). `ExpenseRow` renders name, `formatEur(amountMinor)`, `dayLabel(date)` and `pagó {payer}`. `ExpenseList` has `aria-pressed` Fecha/Importe toggles; `sortExpenses` compares integer minor units; `ExpenseList.dom.test` "switches to one flat list by amount ... and back with Fecha". `appStore` persists `activeToken` under `eb:app`; App tests (e) "reopens without the paste box" and (d) "shows the remembered tricount at once". Deploy gap: see human item 1. |
| 2 | Total equals the Tricount app to the cent; settle-ups never count; income left out with a visible "N ingresos excluidos"; entry count matches Tricount, nothing truncated | VERIFIED (code and capture); app-side match is human | `parseDecimalToMinor` is string arithmetic with no float parse (rejects 3+ decimals). `normalize` sums only rows with `excludedReason === null`: BALANCE gives `transfer`, INCOME gives `income`, SETTLED is not counted, INACTIVE is hidden, a foreign currency or unknown kind is excluded and flagged. `Header` shows `Total gastado`, `N movimientos` and `N ingresos excluidos` (shown when >= 1). Dates are read as `Temporal.PlainDateTime` text, so no time zone can move a month (ledger.test time-zone cases for Kiritimati, Pago_Pago and UTC; the user confirmed "midnight ok" for the two near-midnight entries). `reconcile.real.test.ts` ran (not skipped) and passed: normalizer total and counting-row count equal `scripts/capture.ts`'s independent computation, and shown + hidden + dropped equals `totalUpstreamEntries`. Truncation: `Pagination` links are null, 958 is a non-round count, earliest date is 2024-09-22 (01-SPIKE.md). Only NORMAL/ACTIVE rows exist today, so INCOME, BALANCE, SETTLED and INACTIVE behavior is proven by synthetic fixtures, not live rows. |
| 3 | Refresh button, "last updated", clear Spanish message on 422/429/down, last loaded expenses stay on screen | VERIFIED | `Header` shows `Actualizar` (30 s cooldown from the press, tested between clock ticks) and `Actualizado {hace X}`. `proxy.test.ts` maps registry/login 422 to `UPSTREAM_CLIENT_OUTDATED`, 429 to `UPSTREAM_RATE_LIMITED` (one GET, never retried, never cached), 5xx/timeout/network to `UPSTREAM_UNAVAILABLE`. `es.ts` has a Spanish message for every code. `useSnapshot` keeps `query.data` after a failed refetch; `StaleBanner` shows "No se pudo actualizar: ... Mostrando datos de {age}". App tests: "keeps cached data and explains a 429 with the data age, without retrying", "names TRICOUNT_USER_AGENT when Tricount rejects the app version". No retry or auto-refetch (QueryClient and hook both `retry: false`). |
| 4 | Token not on the allowlist is rejected without reaching Tricount; no credential in the bundle, any response or localStorage | VERIFIED | `handler.ts` order: method (405), exactly one `token` param, `TOKEN_PATTERN`, then allowlist (403) or fail closed with 500 if the allowlist or credentials are missing, all before any upstream call. `gate.test.ts` asserts zero upstream calls, no CORS headers, no leak in bodies, headers or errors. `proxy.test.ts` "leak check" covers responses and logs. Snapshot carries only the projected fields (no alias pointer, `amount_local`, attachments). `npm run check:bundle` run today: `clean (4 files, 9 needles)`, which is the full mode (real credential values and allowed tokens, not `--markers-only`). App test (g) checks localStorage. Live `npm run smoke` run today: POST 405, malformed 400, extra param 400, non-allowlisted 403, allowlisted 200 twice. No `VITE_` variable exists in the source tree. Upstream host and paths are constants and only two calls exist (login, registry read). |
| 5 | After idle the function loads with only server env credentials; a stale User-Agent is fixed by one env var and a redeploy | VERIFIED (code and live smoke); redeploy drill is human | `api/tricount.ts` builds closures only (no login at module load). `readCredentials` reads `TRICOUNT_APP_ID` and `TRICOUNT_DEVICE_TOKEN`, with `TRICOUNT_USER_AGENT` overriding `DEFAULT_USER_AGENT`. `proxy.test.ts` shows it is sent on every upstream request. The session lives in memory, is refreshed with a day of margin, and one 401/403 triggers exactly one re-login (tested: two logins and two GETs, never a loop). Live: the first allowlisted request took 4 443 ms today (login plus registry from a fresh instance) and returned 958 entries using only the Secret env vars; the second took 75 ms from the 30 s cache. README documents the 422 fix and redeploy. |

**Score:** 5/5 truths verified in code and by live proxy evidence (0 behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `api/tricount.ts` | Vercel entry, closures only | VERIFIED | 6 lines, wires `createProxy` to `process.env` and global `fetch`; `tests/api/tricount.test.ts` exercises it |
| `server/handler.ts` | Read-only gate, cache, status mapping | VERIFIED | Substantive, wired from `api/tricount.ts` |
| `server/session.ts`, `server/upstream.ts`, `server/config.ts` | Session reuse, two upstream calls, env config | VERIFIED | Imported by `handler.ts`; single-flight login, timeouts on every call |
| `server/project.ts`, `shared/snapshot.ts` | Slim validated projection | VERIFIED | `snapshotSchema.parse` on output; tested against a committed synthetic fixture |
| `src/domain/normalize.ts`, `money.ts`, `list.ts`, `format.ts` | Cent-exact ledger, sort, grouping, es-ES formatting | VERIFIED | Used by `App.tsx`, `ExpenseList.tsx`, `Header.tsx`; 230 tests pass |
| `src/App.tsx`, `Header.tsx`, `ExpenseList.tsx`, `ExpenseRow.tsx`, `StaleBanner.tsx`, `PasteBox.tsx` | Spanish single-page UI | VERIFIED | All rendered from `App`; no placeholder content |
| `src/data/useSnapshot.ts`, `fetchSnapshot.ts`, `src/state/appStore.ts`, `src/storage/snapshotCache.ts` | Remembered tricount, cached snapshot, stale-while-revalidate | VERIFIED | Cache validated with Zod on read and dropped when invalid |
| `scripts/smoke.ts`, `scripts/check-bundle.ts`, `scripts/register.ts`, `scripts/capture.ts` | Deployed lock-down check, secret scan, one-time registration, capture | VERIFIED | `smoke` and `check:bundle` run today; the other two were run by the user (their outputs sit in the git-ignored `.private/`, not opened) |
| `vercel.json` | Region pin | VERIFIED | `cdg1` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `PasteBox` | `useSnapshot` | `App.submit` sets `pendingToken` | WIRED | Same-token resubmit calls `refetch` |
| `useSnapshot` | `/api/tricount` | `fetchSnapshot` | WIRED | `cache: 'no-store'`, error body parsed into `ApiError` code |
| `api/tricount.ts` | Tricount | `handler` then `upstream.ts` | WIRED | Live smoke returns 958 entries |
| `query.data` | `normalize` | `useMemo` in `App` | WIRED | Feeds `Header` totals and `ExpenseList` rows |
| `Header` | `fetchedAt` | `formatAge` with `useNow` | WIRED | |
| `useSnapshot` success | `appStore.activeToken` | inside `queryFn`, skipped if `signal.aborted` | WIRED | Header test "does not re-remember the token when a background refresh finishes after Cambiar" |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `Header` / `ExpenseList` | `ledger.rows`, `totalSpentMinor` | `normalize(query.data)` from `/api/tricount` | Yes: live registry projected to 958 entries (smoke) | FLOWING |
| `StaleBanner` | `query.error.code`, `query.data.fetchedAt` | TanStack Query state | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Types | `npm run typecheck` (Node 26.15.1) | exit 0 | PASS |
| Lint | `npm run lint` | "Checked 58 files. No fixes applied." | PASS |
| Tests | `npx vitest run` | 16 files, 230 tests, 0 skipped | PASS |
| No secrets in build | `npm run check:bundle` | `clean (4 files, 9 needles)` | PASS |
| Live lock-down matrix | `npm run smoke` (production) | 6/6 PASS; allowlisted 200 with 958 entries, 239 224 bytes | PASS |
| Deployed bundle is current | grep `index-DDxpsEWU.js` for 'Total gastado', 'Importe', 'ingresos excluidos' | 0 matches (local build: 1 each) | STALE: redeploy needed (human item 1) |

### Probe Execution

No `probe-*.sh` files exist and none are declared by the phase's plans. Step skipped.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| DATA-01 | 01-02, 01-06 | Paste link or token, validate, remember | SATISFIED | `token.ts`, `appStore.ts`, App tests (a), (c), (e), (f) |
| DATA-02 | 01-02, 01-03 | Live load via read-only proxy | SATISFIED | `handler.ts`; live smoke |
| DATA-03 | 01-02, 01-03 | Server-side allowlist | SATISFIED | `readAllowedTokens`; gate tests; live 403 |
| DATA-04 | 01-04 | Server credentials, session reuse, one re-login | SATISFIED | `session.ts`, `proxy.test.ts`; live call with env credentials only |
| DATA-05 | 01-02, 01-03 | Slim validated projection | SATISFIED | `project.ts`, `snapshotSchema` |
| DATA-06 | 01-04, 01-06 | Spanish error plus last data kept | SATISFIED | `es.ts`, `StaleBanner`, App tests |
| DATA-07 | 01-04 | User-Agent via env var | SATISFIED in code; drill is human | `config.ts`; proxy tests |
| DATA-08 | 01-06 | Manual refresh and last-updated | SATISFIED | `Header` and its tests |
| DATA-09 | 01-07 | Only normal expenses count; income excluded with count | SATISFIED | `normalize.ts`; ledger tests; header count |
| DATA-10 | 01-07 | Cent-exact totals; dates from strings | SATISFIED vs independent computation; app-side match is human | `money.ts`, `Temporal.PlainDateTime`, reconcile test |
| EXP-03 | 01-07 | Sort by date or amount | SATISFIED | `ExpenseList`, `list.ts`, tests |

REQUIREMENTS.md marks all 11 `[x]` and "Complete". No orphaned requirement: the IDs mapped to Phase 1 in REQUIREMENTS.md are exactly the 11 in the roadmap.

### Decision Coverage

All trackable CONTEXT.md decisions are honored by shipped artifacts (21 of 21, none missing). Non-blocking gate.

### Test Quality Audit

| Test File | Linked Req | Active | Skipped | Circular | Assertion Level | Verdict |
|-----------|-----------|--------|---------|----------|-----------------|---------|
| `tests/domain/ledger.test.ts` | DATA-09, DATA-10, EXP-03 | all | 0 | No (hand-built synthetic fixture, expected cents asserted) | Value | OK |
| `tests/domain/reconcile.real.test.ts` | DATA-10 | 4 | 0 here (it skips on a clean checkout without `.private/`) | No: compares `normalize` with `capture.ts`, a separate parser (`toCents`) | Value | OK, but it proves consistency with an independent computation, not the app's own total |
| `tests/server/gate.test.ts`, `proxy.test.ts`, `project.test.ts` | DATA-02..07 | all | 0 | No | Status and value, including call counts | OK |
| `src/App.dom.test.tsx`, `Header.dom.test.tsx`, `ExpenseList.dom.test.tsx` | DATA-01, 06, 08, EXP-03 | all | 0 | No | Behavioral | OK |

**Disabled tests on requirements:** 0. **Circular patterns detected:** 0. **Insufficient assertions:** 0. The only `skipIf` is the real-data reconciliation, which depends on git-ignored files and ran in this session.

### Anti-Patterns Found

No `TBD`, `FIXME` or `XXX` markers in source or tests. No stubs or hardcoded-empty props. The 15 findings in `01-REVIEW.md` (0 critical, 8 warning, 7 info) are all still `open` in `01-REVIEW-DISPOSITION.md`. I re-read the cited code for the ones that touch phase goals. None breaks a success criterion on the happy path, so none is classed as a gap. They are listed as warnings for triage.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/App.tsx` | 30-46 | Error screen for a remembered tricount with no cached snapshot has only "Actualizar", no "Cambiar" (WR-01); the persisted `activeToken` is not re-validated | Warning | Dead end after a permanent error (for example `TOKEN_NOT_ALLOWED`) when the snapshot cache is empty. Only clearing site data recovers. |
| `src/data/useSnapshot.ts`, `src/storage/snapshotCache.ts` | 14, 24 / 23-44 | `readSnapshot` and `localStorage` access are unguarded and there is no error boundary (WR-02) | Warning | Blank page where storage access throws (blocked-storage privacy modes) |
| `src/main.tsx` | 19-21 | `await import('temporal-polyfill/global')` has no error handling (WR-03) | Warning | Blank page on older browsers if the polyfill chunk fails to load |
| `src/domain/normalize.ts` | 138 | `unknownStatusCount` increments for rows that do not count, while the message says they count (WR-04) | Warning | Misleading header text for an unseen status on an INCOME, BALANCE or foreign-currency row; no live row has such a status today |
| `server/project.ts` | 14-24, 54-55 | Items under a non-`RegistryEntry` key or non-object items are skipped before the totals (WR-05) | Warning | Breaks the "nothing silently left out" invariant if upstream adds a wrapper type; not triggered by live data (958 of 958 recognized) |
| `server/handler.ts` | 101-102, 139-145 | A projection exception maps to `UPSTREAM_UNAVAILABLE` with no cause logged (WR-06) | Warning | Operability only |
| `scripts/register.ts` | 40-41, 58-89 | A network failure leaves a misleading `# PENDING` file (WR-07) | Warning | One-time script; recovery needs the user to delete the file |
| `src/domain/format.ts` | 22-34 | Always formats as EUR (WR-08) | Warning | Wrong unit for a non-EUR tricount; this one is EUR on 958 of 958 entries |
| `vercel.json`, `Header.tsx`, `normalize.ts`, others | various | IN-01 to IN-07 (no CSP or frame headers, aria-label replaces the button name, unused `ENTRY_COUNT_MODE` branch, unused `Ledger` fields, small tooling hazards) | Info | Hardening and cleanup; no goal impact |

WR-01 and WR-02 are the ones most likely to be felt by the two real users. Fixing them before Phase 2 (a "Cambiar" action on the error screen, and a `try/catch` around the storage reads) is advisable but not a phase gate.

### Human Verification Required

These are the outstanding manual checks. The phase is an end-user phase (a UI on a phone), so they cannot be auto-passed. None is a code defect.

#### 1. Redeploy, then confirm the current UI is live

**Test:** Deploy the current `main` to production. Confirm the Vercel build succeeds on Node 26.x, then open https://expenses-bridge.vercel.app on a phone and paste the sharing link.
**Expected:** Header shows `Total gastado`, `N movimientos` and any `N ingresos excluidos`. Month-grouped list with Fecha/Importe toggles.
**Why human:** The live bundle predates plan 01-07 (no 'Total gastado', 'Importe' or 'ingresos excluidos' strings), and the Vercel build under Node 26 has not been observed. Do this first, because the other items depend on it.

#### 2. Total matches the Tricount app to the cent

**Test:** Compare `Total gastado` with the Tricount app's total.
**Expected:** Identical to the cent.
**Why human:** The reference value exists only in the Tricount app.

#### 3. Entry count matches the Tricount app

**Test:** Compare the header movement count with the app's entry count.
**Expected:** Equal (958 at capture time).
**Why human:** No app-side count was recorded, so "nothing truncated" currently rests on indirect evidence.

#### 4. Phone readability and month header format

**Test:** Scroll the list, toggle sorts, read a month header.
**Expected:** `diciembre 2026 · 1.234,50 €` style headers, no horizontal scroll, readable rows.
**Why human:** Visual.

#### 5. User-Agent 422 drill and cold start

**Test:** Put a bogus `TRICOUNT_USER_AGENT` in Vercel, redeploy, reload, then remove it and redeploy.
**Expected:** The Spanish message names `TRICOUNT_USER_AGENT`, the last expenses stay on screen, and the app recovers with no code change.
**Why human:** It needs a real redeploy against the real upstream.

#### 6. DevTools credential check

**Test:** Inspect Network responses, Local Storage and loaded scripts on the deployed app.
**Expected:** No app UUID, device token or session token anywhere.
**Why human:** Real-browser confirmation of a plan check.

#### 7. Reload, refresh and Cambiar flow

**Test:** Reload, press Actualizar twice, press Cambiar, paste again.
**Expected:** Remembered tricount appears immediately, the second refresh waits 30 s, Cambiar returns to the paste box.
**Why human:** Perceived speed and flow on a real device.

### Gaps Summary

No gaps. Every must-have truth holds in the repository and the live proxy passes today's smoke run. The phase is `human_needed` because the deployed frontend is behind the repo and the app-side comparisons (total, count, phone layout, the User-Agent drill, a DevTools pass) were never recorded. The 8 open review warnings are not blockers, but WR-01 (no way out of an error screen) and WR-02 (unguarded storage reads) are worth fixing before Phase 2.

---

_Verified: 2026-12-30T12:45:00Z_
_Verifier: Claude (gsd-verifier)_
