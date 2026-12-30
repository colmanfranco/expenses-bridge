---
phase: 01-live-tricount-expenses
plan: 07
subsystem: domain
tags: [temporal, node-26, temporal-polyfill, money, normalizer, react, vitest, es-ES]

requires:
  - phase: 01-live-tricount-expenses
    provides: "Snapshot contract and proxy (01-04), deployed function and spike answers (01-05), paste box, Header and snapshot cache (01-06)"
provides:
  - "Integer-cent money parsing and the snapshot-to-Ledger normalizer with the confirmed counting policy"
  - "Month grouping and deterministic sorting (date, amount)"
  - "Month-grouped / flat amount-sorted expense list with greyed income, settle-up and not-counted rows"
  - "Header total, entry count, excluded-income count and warning lines"
  - "Temporal for every date and clock in the repo, on Node 26, with a lazily loaded browser polyfill"
affects: [02-categorize-expenses, 03-spending-insights]

actuals:
  tokens: 40000
  tasks: 3
  commits: 7
plan_head_before: 9260db239ec1e2d9a764b0e4617ba4401e81130c
plan_head_after: 9242c9bb1d59f465bdbb8cfa85cf5cd8b7505081

tech-stack:
  added: ["temporal-polyfill 1.0.9 (exact, browser fallback only)", "@types/node 26.6.12"]
  patterns:
    - "shared/clock.ts is the only place that reads the clock (Temporal.Now) and converts ms to ISO instants; callers inject a clock where tests need to control time"
    - "Upstream wall-clock dates are read as Temporal.PlainDateTime, never as an instant"
    - "Counting policy lives in one constants block in src/domain/normalize.ts"

key-files:
  created:
    - shared/clock.ts
    - src/domain/money.ts
    - src/domain/normalize.ts
    - src/domain/list.ts
    - src/features/expenses/ExpenseRow.tsx
    - src/features/expenses/ExpenseList.dom.test.tsx
    - tests/domain/ledger.test.ts
    - tests/domain/reconcile.real.test.ts
    - tests/shared/clock.test.ts
    - .nvmrc
  modified:
    - package.json
    - package-lock.json
    - tsconfig.json
    - tsconfig.app.json
    - README.md
    - server/handler.ts
    - scripts/capture.ts
    - scripts/register.ts
    - scripts/smoke.ts
    - src/main.tsx
    - src/App.tsx
    - src/domain/format.ts
    - src/hooks/useNow.ts
    - src/data/useSnapshot.ts
    - src/features/expenses/ExpenseList.tsx
    - src/features/expenses/Header.tsx
    - src/i18n/es.ts
    - .planning/phases/01-live-tricount-expenses/01-SPIKE.md

key-decisions:
  - "Counting policy (D-18): option-active. ACTIVE expenses count, INACTIVE is hidden, SETTLED is shown but not counted, header count = rows shown"
  - "Runtime moves to Node 26 (native Temporal); browsers without Temporal get temporal-polyfill 1.0.9 as a lazily loaded chunk; server and api code never import it"
  - "Upstream date text is wall-clock without a zone, read with Temporal.PlainDateTime, so no time zone can move an entry to another day or month"
  - "Clocks are injectable (nowMs, useNow(interval, clock), Header clock prop, ProxyDeps.now) because fake timers do not move Temporal.Now"
  - "The wire and storage formats stay as before: fetchedAt is an ISO instant with three fractional digits and savedAtMs is epoch milliseconds"

patterns-established:
  - "Time: import nowMs / toIsoInstant / isoToMs from shared/clock.ts; no Date anywhere in src, shared, server, scripts, api or tests"
  - "Real-data tests read .private/ at runtime, skip without it and embed no real value"

requirements-completed: [DATA-09, DATA-10, EXP-03]

coverage:
  - id: D1
    description: "Runtime and tooling on Node 26 with Temporal types (engines, .nvmrc, README, @types/node, tsconfig lib ESNext.Temporal); the whole suite passes under Node 26"
    verification:
      - kind: unit
        ref: "npx vitest run (230 passed under node v26.15.1) and npm run typecheck"
        status: pass
    human_judgment: false
  - id: D2
    description: "temporal-polyfill loaded from src/main.tsx only when globalThis.Temporal is undefined, built as its own chunk and absent from the main bundle"
    verification:
      - kind: other
        ref: "npm run build: dist/assets/global.esm-*.js is a separate chunk imported dynamically; main bundle has no polyfill internals"
        status: pass
    human_judgment: true
    rationale: "The fallback path was exercised in Node by deleting the native global and importing the polyfill; it was not run in an actual iPhone Safari older than 27.3"
  - id: D3
    description: "Existing date and clock code migrated to Temporal with unchanged wire and storage formats; an entry saved by the previous release still loads"
    verification:
      - kind: unit
        ref: "tests/shared/clock.test.ts and tests/storage/snapshotCache.test.ts#still loads an entry written by the release that used Date.now"
        status: pass
      - kind: unit
        ref: "tests/server/proxy.test.ts and tests/domain/format.test.ts (formatAge)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Money parsing, normalizer (policy constants, kinds, statuses, currencies, drops), month grouping and deterministic sorting"
    requirement: "DATA-09, DATA-10, EXP-03"
    verification:
      - kind: unit
        ref: "tests/domain/ledger.test.ts"
        status: pass
      - kind: unit
        ref: "tests/domain/format.test.ts#formatEur / monthLabel and dayLabel"
        status: pass
    human_judgment: false
  - id: D5
    description: "Month-grouped list with es-ES headers, Importe flat list, greyed Ingreso / Liquidación / No cuenta rows, descriptions rendered as text"
    requirement: "EXP-03, DATA-09"
    verification:
      - kind: unit
        ref: "src/features/expenses/ExpenseList.dom.test.tsx"
        status: pass
    human_judgment: true
    rationale: "Phone readability without horizontal scrolling is visual; the human check on the deployed app is still open"
  - id: D6
    description: "Header shows Total gastado, entry count, N ingresos excluidos (hidden at 0) and the two warning lines"
    requirement: "DATA-09"
    verification:
      - kind: unit
        ref: "src/features/expenses/Header.dom.test.tsx and src/App.dom.test.tsx#(a)"
        status: pass
    human_judgment: false
  - id: D7
    description: "The normalizer total and counting-expense count equal the independent capture computation on the real snapshot, and near-midnight entries keep the upstream calendar date"
    requirement: "DATA-10"
    verification:
      - kind: unit
        ref: "tests/domain/reconcile.real.test.ts (ran locally against .private/, 4 passed, not skipped)"
        status: pass
    human_judgment: false
  - id: D8
    description: "The header total equals the Tricount app's total to the cent on the deployed app"
    requirement: "DATA-10"
    verification: []
    human_judgment: true
    rationale: "The reference total exists only in the Tricount app; the user chose option-active without reporting a different total, but did not explicitly confirm the app total equals the app's. Task 3 human check on the deployed app is open"

duration: 13min
completed: 2026-12-30
status: complete
---

# Phase 1 Plan 07: Counting policy, domain and expense list Summary

**Cent-exact spending total and month-grouped, sortable expense list (ACTIVE-only counting policy, Temporal-based dates on Node 26 with a lazy browser polyfill), with the policy recorded in 01-SPIKE.md**

## Performance

- **Duration:** about 13 min for this continuation (the Task 1 decision checkpoint ran earlier, with a previous executor)
- **Started:** 2026-12-30T11:00:00Z (approximate)
- **Completed:** 2026-12-30T11:13:00Z
- **Tasks:** 3 plus the user-directed Node 26 / Temporal prep task
- **Files modified:** 34 files changed across 7 commits (including the plan metadata commit to come)

## Accomplishments

- Prep (user-directed): Node 26 runtime, `ESNext.Temporal` lib, `temporal-polyfill` 1.0.9 as a lazily loaded chunk, and every `Date` use in the repo moved to Temporal behind `shared/clock.ts`, with wire and storage formats unchanged.
- Money, normalizer and list domain: integer-cent parsing, the Ledger with the confirmed counting policy, month grouping and deterministic sorting.
- Expense list: month headers like `diciembre 2026 · 535,50 €`, `Fecha` / `Importe` control, greyed `Ingreso` / `Liquidación` / `No cuenta` rows, descriptions rendered only as text.
- Header: `Total gastado`, entry count, `N ingresos excluidos` and warning lines, so nothing is left out of the total silently.
- Real-data reconciliation test that reads `.private/` at runtime and embeds no real value; the counting policy is recorded in 01-SPIKE.md.

## Counting policy (D-18)

- **Option chosen by the user:** `option-active` ("option-active, midnight ok")
- **`HIDDEN_STATUSES`:** `['INACTIVE']`
- **`NOT_COUNTED_STATUSES`:** `['SETTLED']`
- **`KNOWN_STATUSES`:** `['ACTIVE', 'INACTIVE', 'SETTLED']`
- **`ENTRY_COUNT_MODE`:** `'rows'`
- **`POLICY_KEY`:** `'ACTIVE'` (so `tests/domain/reconcile.real.test.ts` runs, not skipped)
- **Near-midnight result:** user answered "midnight ok": both near-midnight entries show the same calendar day in the app as in the upstream date text.
- **Total versus the app:** the user selected the option and did not report a different total or count, but did not explicitly state that the app's total equals the app total this normalizer produces; this is recorded as "not explicitly confirmed", not as confirmed. Verified locally: the normalizer total and counting-expense count equal the independent capture computation for `ACTIVE` on the real snapshot. The comparison with the Tricount app itself stays as the Task 3 human check on the deployed app.

## Task Commits

1. **Prep A: Node 26 for native Temporal** - `e3aa3fb` (chore)
2. **Prep B: lazy temporal-polyfill** - `c6d9746` (feat)
3. **Prep C: Temporal for existing date and clock code** - `398fc7e` (refactor)
4. **Task 1: counting-policy decision** - decision only, no commit (recorded in `9242c9b`)
5. **Task 2: tracer, total to the cent and month-grouped list** - `c0beef8` (feat)
6. **Task 3 RED: failing tests** - `42addd0` (test)
7. **Task 3 GREEN: sortable list, greyed rows, header totals** - `d5fd6ed` (feat)
8. **Task 3 docs: Reconciliation decision in 01-SPIKE.md** - `9242c9b` (docs)

**Plan metadata:** recorded in the `docs(01-07): complete ...` commit that follows this file.

## TDD (Task 3)

- **RED:** `ExpenseList.dom.test.tsx` (sort control, badges, XSS text, empty state) and new `Header.dom.test.tsx` cases failed (10 failing before GREEN). Target tests `switches to one flat list by amount with Importe and back with Fecha` and `shows the total spent and the entry count` were captured with the TAP reporter and classified `RED_EVIDENCE_OK` (`target_test_failed`) by `gsd-tools check tdd-red-evidence`; semantic assessment: the targets executed and failed on their first planned assertion (no Fecha button, no Total gastado text), not on a load, import or syntax fault. To make the failure message parseable as TAP the two target tests start with `queryBy…` plus `not.toBeNull()`, because testing-library's multi-line DOM dump in `getBy…` messages was rejected as non-TAP data. Evidence files are in the ignored `.gsd/tdd-evidence/01-07/`.
- **GREEN:** `ExpenseRow`, sort control and Header changes; 230 tests passed.
- **REFACTOR:** none needed.
- **Real reconciliation test** passes from its creation, because the normalizer it checks was built in Task 2 (a verification test, not a new behavior).

## Files Created/Modified

See the frontmatter `key-files`. Highlights: `shared/clock.ts` (the single clock and ISO-instant helper), `src/domain/{money,normalize,list,format}.ts`, `src/features/expenses/{ExpenseList,ExpenseRow,Header}.tsx`, `tests/domain/{ledger,reconcile.real}.test.ts`.

## Decisions Made

- Counting policy `option-active` (see above), recorded in 01-SPIKE.md.
- Node 26 and Temporal everywhere, with the approved polyfill only in the browser and only when needed.
- Upstream dates are zone-less wall-clock text and are read with `Temporal.PlainDateTime`; month and day come from the plain date. This gives the same bucket as the first 7 / 10 characters for well-formed text and cannot be moved by a time zone.
- `ProxyDeps.now` stays `() => number` (epoch ms) so the plan 01-04 contract and every existing test double stay valid.

## Deviations from Plan

### User-directed scope change (not Rules 1-4)

**1. Node 26 runtime, Temporal for all dates (including existing code), lazy browser polyfill**
- **Direction:** the user chose "Node 26 + browser fallback" and "Everything, including existing code", and approved `temporal-polyfill@1.0.9`.
- **Done:** `engines` 26.x, `.nvmrc`, README, `@types/node` 26.6.12 (exact), `ESNext.Temporal` in both tsconfigs (TypeScript's own types, no hand-written ambient types); `shared/clock.ts`; `formatAge`, `useNow`, `useSnapshot`, `App`, `server/handler.ts`, `scripts/{capture,register,smoke}.ts` and all tests moved off `Date`; polyfill loaded from `src/main.tsx` only when `globalThis.Temporal` is undefined.
- **Verified:** Vite 8, Vitest 5, jsdom 31, TypeScript 7 and Biome accept Node 26 (engines read from the registry, suite run on v26.15.1); the production build emits the polyfill as its own ~57 kB chunk and the main bundle contains none of its internals; the polyfill was exercised in Node by deleting the native global (same results for the helpers and the es-ES month/day formatting).
- **Commits:** `e3aa3fb`, `c6d9746`, `398fc7e`
- **Notes:**
  - `.claude/CLAUDE.md` still says Node 24.x in its stack table (not edited, as instructed).
  - The next Vercel deploy runs on Node 26 (from `engines`). Redeploy after pushing and run `npm run smoke`.
  - `temporal-polyfill` brings two small transitive packages from the same author (`temporal-spec`, `temporal-utils`).
  - `Instant#toString` drops zero fractions, so `toIsoInstant` forces three fractional digits to keep the previous `toISOString` wire shape.
  - Vitest fake timers do not move `Temporal.Now`, so clocks are injectable (`useNow(interval, clock)`, a `clock` prop on `Header`, `ProxyDeps.now`); the Header tests drive their own clock.

### Auto-fixed and plan-interpretation deviations

**2. [Rule 3 - Blocking] Month bucketing uses `Temporal.PlainDateTime` instead of slicing the raw string**
- **Found during:** Task 2 (user-directed Temporal rule versus the plan's "first 7 characters of the raw string")
- **Fix:** `parseUpstreamDate` reads the text as a plain date-time; `date`, `month` and `sortKey` derive from it (`sortKey` is the normalized ISO text with six fractional digits). A date that is not a date-time is dropped and counted in `diagnostics.dropped` (the plan only listed unparseable amounts).
- **Files:** `src/domain/normalize.ts`, `tests/domain/ledger.test.ts`
- **Verification:** time-zone tests under `Pacific/Kiritimati`, `Pacific/Pago_Pago` and `UTC`; real near-midnight entries keep their upstream calendar date (`reconcile.real.test.ts`).
- **Committed in:** `c0beef8`

**3. [Rule 3 - Blocking] User-facing strings live in `src/i18n/es.ts`, so two acceptance greps are literal-unmet**
- **Found during:** Task 3
- **Issue:** the criteria `grep -c "Liquidación" src/features/expenses/ExpenseRow.tsx` and `grep -c "ingreso excluido" src/features/expenses/Header.tsx` expect the literals in those component files; the project constraint is a single `es.ts` module for UI text.
- **Fix:** the strings are in `src/i18n/es.ts` (`badgeTransfer`, `incomeExcluded`) and the components use them. Behavior is covered by tests that assert the rendered text. The two greps return 0 for the component files and 1 for `es.ts`.
- **Committed in:** `d5fd6ed`

**4. [Rule 2 - Missing critical] Singular forms of the two warning lines**
- **Issue:** the plan wording would read "1 movimientos"; added singular variants and a test.
- **Files:** `src/i18n/es.ts`, `src/features/expenses/Header.dom.test.tsx`
- **Committed in:** `d5fd6ed`

**5. [Rule 1 - Bug avoided] `formatEur` formats an exact decimal string**
- **Issue:** the plan divided minor units by 100 and formatted a float; the implementation builds the decimal text from integers (`123450` gives `1.234,50 €`), so no float is involved.
- **Committed in:** `c0beef8`

**6. App-level test updated**
- `src/App.dom.test.tsx` case (a) expected `12 movimientos` (upstream entries). Under the confirmed policy the header count is the rows shown (the INACTIVE entry is hidden), so it now expects `11 movimientos`, the `Total gastado` line, the excluded-income line and the sort control.

**7. Normalizer note corrected in 01-SPIKE.md**
- The earlier note said the normalizer takes an absolute value; the plan prohibits `Math.abs`. Reworded to the negated signed sum (no deviation in code).

---

**Total deviations:** 1 user-directed scope change, 3 plan-interpretation or blocking fixes, 1 missing-critical, 2 minor notes
**Impact on plan:** no scope creep beyond the user-directed Temporal migration; the plan's contracts (`createProxy` deps, snapshot schema, cache format) are unchanged.

## Issues Encountered

- `Temporal.PlainYearMonth#toLocaleString('es-ES')` throws "Mismatched calendars"; month names are formatted from a `Temporal.PlainDate` (ISO calendar) instead. Native and polyfill give identical output.
- `PlainDateTime` has no `toPlainYearMonth`; the month comes from `toPlainDate().toPlainYearMonth()`.

## User Setup Required

None - no external service configuration required. After pushing: redeploy (Node 26 comes from `engines`) and run `npm run smoke`.

## Open human check

Task 3's human check is still open: on the deployed app with the real tricount, confirm that `Total gastado` equals the Tricount app's total to the cent, the entry count matches, month headers read like `diciembre 2026 · 1.234,50 €`, `Importe` gives one flat list and `Fecha` restores the months, and rows are readable on a phone without horizontal scrolling. Also worth a look on an iPhone older than Safari 27.3 (polyfill path).

## Next Phase Readiness

- Phase 2 consumes the `Ledger` / `LedgerRow` shape (ids, names, month, amount, payer) and the row has room beside the name for the category pill.
- Counting policy changes are a one-block edit in `src/domain/normalize.ts`.

## Self-Check: PASSED

Created files exist, all seven task commits are ancestors of HEAD, the coverage block classifies without errors (D2, D5, D8 route to a human by design), and the final verification passed under Node v26.15.1: `npx vitest run` (230 passed), `npm run typecheck`, `npm run lint`, `npm run check:bundle` (`clean (`), `node scripts/check-bundle.ts --secrets-only` on 01-SPIKE.md (`clean (`), and `reconcile.real.test.ts` ran against `.private/` (4 passed, not skipped).

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-30*
