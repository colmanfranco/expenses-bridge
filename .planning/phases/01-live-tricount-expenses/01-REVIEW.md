---
phase: 01-live-tricount-expenses
reviewed: 2026-12-30T12:30:00Z
depth: standard
files_reviewed: 62
files_reviewed_list:
  - .gitignore
  - .npmrc
  - .nvmrc
  - api/tricount.ts
  - biome.json
  - index.html
  - package.json
  - README.md
  - scripts/capture.ts
  - scripts/check-bundle.ts
  - scripts/register.ts
  - scripts/smoke.ts
  - server/config.ts
  - server/handler.ts
  - server/project.ts
  - server/session.ts
  - server/upstream.ts
  - shared/clock.ts
  - shared/snapshot.ts
  - shared/token.ts
  - src/App.dom.test.tsx
  - src/App.tsx
  - src/data/fetchSnapshot.ts
  - src/data/useSnapshot.ts
  - src/domain/format.ts
  - src/domain/list.ts
  - src/domain/money.ts
  - src/domain/normalize.ts
  - src/domain/token.ts
  - src/features/expenses/ExpenseList.dom.test.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/ExpenseRow.tsx
  - src/features/expenses/Header.dom.test.tsx
  - src/features/expenses/Header.tsx
  - src/features/expenses/StaleBanner.tsx
  - src/features/setup/PasteBox.tsx
  - src/hooks/useNow.ts
  - src/i18n/es.ts
  - src/index.css
  - src/main.tsx
  - src/state/appStore.ts
  - src/storage/snapshotCache.ts
  - src/test-setup.ts
  - tests/api/tricount.test.ts
  - tests/dev/devApi.test.ts
  - tests/domain/format.test.ts
  - tests/domain/ledger.test.ts
  - tests/domain/reconcile.real.test.ts
  - tests/domain/token.test.ts
  - tests/fixtures/synthetic-registry.json
  - tests/fixtures/synthetic-snapshot.json
  - tests/scripts/pipeline.test.ts
  - tests/scripts/tools.test.ts
  - tests/server/gate.test.ts
  - tests/server/project.test.ts
  - tests/server/proxy.test.ts
  - tests/shared/clock.test.ts
  - tests/storage/snapshotCache.test.ts
  - tsconfig.app.json
  - tsconfig.json
  - vercel.json
  - vite.config.ts
findings:
  critical: 0
  warning: 8
  info: 7
  total: 15
  necessity: 1
status: issues_found
---

# Phase 1: Code Review Report

**Reviewed:** 2026-12-30T12:30:00Z
**Depth:** standard
**Files Reviewed:** 62
**Status:** issues_found

## Summary

I read all 62 files in scope. I did not open anything under `.private/`. I also ran `npm run typecheck`, `npm run lint` and `npx vitest run` under Node 26: typecheck and lint are clean and all 230 tests pass. I read `necessity-review.md` and applied it. Two files, `ExpenseList.dom.test.tsx` and `tests/domain/token.test.ts`, were not opened individually. Both are test files and cover code I reviewed directly.

The security posture the brief asks for holds in the code:
- The proxy is GET-only with one route.
- It checks the token regex, then the allowlist, before any upstream call. It fails closed when the allowlist or credentials are missing.
- It sets no CORS headers.
- Upstream host and paths are constants.
- Error bodies and logs carry only a code and an upstream status.
- No `VITE_` secrets exist.
- Money goes through string-to-integer-cents parsing with no floats.
- `vite.config.ts` `server.fs.deny` restates Vite 8's defaults and adds `**/.private/**`. A test (`tests/dev/devApi.test.ts`) probes it.
- `scripts/check-bundle.ts` fails closed on every missing credential or variable.
- `git ls-files` shows no tracked credential or capture file.

I found no Critical issues. The 8 warnings are robustness and correctness gaps. The most user-visible ones are:
- a dead-end error screen with no way to change the tricount (WR-01);
- an unguarded `localStorage` read that can blank the whole app (WR-02);
- a header warning that tells the user a row counts when it does not (WR-04).

## Warnings

### WR-01: A remembered tricount that fails with no cached snapshot is a dead end

**File:** `src/App.tsx:30-46`, `src/state/appStore.ts:11-23`
**Issue:** When `remembered && query.error` and no data exists, the screen offers only "Actualizar". There is no "Cambiar" button or any path back to the paste box. The error codes this can show include permanent ones: `TOKEN_NOT_ALLOWED` (token removed from the allowlist), `TRICOUNT_NOT_FOUND`, and `INVALID_TOKEN`.
- The persisted `activeToken` is read back as-is from `localStorage` (`eb:app`) and never validated against `TOKEN_PATTERN`. A corrupted or hand-edited value therefore produces `INVALID_TOKEN` forever.
- The cached snapshot is disposable (D-05). It is dropped whenever its schema changes, and then a failing proxy leaves the user stuck.
- The only recovery is clearing site data in devtools. `tests/` covers the retry button on this screen but not any way out.

**Fix:** Render the same "Cambiar" action on this screen, wired to the existing `onChange` logic (`setActiveToken(null); setPendingToken(null)`). Also validate the persisted value, for example with a `merge` or `migrate` step in the `persist` options (`isValidToken(state.activeToken) ? state.activeToken : null`).

### WR-02: Unguarded `localStorage` reads can crash the render, and a storage failure fails an otherwise successful load

**File:** `src/data/useSnapshot.ts:14,24`, `src/storage/snapshotCache.ts:23-44`
**Issue:** `writeSnapshot` is wrapped in try/catch with the comment "Quota or private-mode failures must not break the app", but the read side is not.
- `readSnapshot(localStorage, token)` runs inside `useMemo` during render. Merely touching `localStorage`, or calling `getItem` or `removeItem`, can throw (`SecurityError` when storage is blocked, as in some Safari/Chrome privacy modes).
- There is no React error boundary anywhere, so the app renders a blank page.
- Inside `queryFn`, `useAppStore.getState().setActiveToken(...)` goes through zustand's `persist` and writes to `localStorage`. If that throws (quota or blocked storage), the whole query rejects with a `DOMException`, not an `ApiError`. The fresh snapshot is discarded and the UI shows the generic "error inesperado" message, although Tricount answered fine.

**Fix:** Wrap `getItem` and `removeItem` in `readSnapshot` in try/catch and return `null`. Resolve `localStorage` lazily, inside a try block. Run `setActiveToken` in `onSuccess`, or wrap it in try/catch inside `queryFn`. Add a top-level error boundary in `main.tsx`.

### WR-03: A failed polyfill chunk load leaves a blank page

**File:** `src/main.tsx:19-21`
**Issue:** `await import('temporal-polyfill/global')` has no error handling. On browsers without native Temporal (the older-iPhone case the comment names), a network blip or a failed chunk fetch rejects the top-level await. The module then never renders, with no UI at all.

The scheme also relies on an implicit ordering invariant. Every statically imported module (App, `clock.ts`, `format.ts`, `normalize.ts`) must not touch `Temporal` at module-evaluation time, because imports are hoisted above the `await`. This holds today, but nothing enforces it.

**Fix:** Wrap the import in try/catch. On failure, render a minimal Spanish error with a reload button (or `root.textContent = ...`). Add a comment, or a test, that the static imports must not reference `Temporal` at top level.

### WR-04: The "estado nuevo ... sí cuenta en el total" warning also counts rows that do not count

**File:** `src/domain/normalize.ts:138`
**Issue:** `unknownStatusCount` is incremented for every non-hidden row whose status is not in `KNOWN_STATUSES`. It does not check `counts`, `kind` or currency. `es.unknownStatusWarning` tells the user those movements "sí cuentan en el total". For an INCOME or BALANCE row, an unknown-kind row, or a foreign-currency row with an unseen status, that statement is false: the row is excluded from the total. The header can claim a total includes entries that it does not include, which is the silent-inflation misreport this warning exists to prevent.

**Fix:** Increment only when the row counts: `if (counts && !KNOWN_STATUSES.includes(entry.status)) unknownStatusCount += 1;`. If unseen statuses on non-counting rows should still be reported, give them their own wording or counter.

### WR-05: Upstream entries under a non-`RegistryEntry` key, or with a non-object value, vanish without being counted

**File:** `server/project.ts:14-24,54-55`
**Issue:** `wrapped()` skips non-object values. The projection loop then skips every wrapper key other than `RegistryEntry` with a bare `continue` that happens before `total += 1`. If Tricount ever wraps entries under another key (a renamed or additional type), or emits a malformed item, those items are dropped. They appear in neither `diagnostics.dropped` nor `totalUpstreamEntries`.
- This defeats the invariant the tests assert: "shown + hidden + dropped = totalUpstreamEntries".
- The reconciliation guarantee only covers entries the code already recognizes.
- No header warning appears, which contradicts the D-02/DATA-09 intent that nothing is left out silently.

**Fix:** Count every wrapper item in `total`. Count unrecognized keys or non-object values in `dropped`, so the header warning fires:
```ts
for (const wrapper of Array.isArray(reg.all_registry_entry) ? reg.all_registry_entry : []) {
  if (!isObj(wrapper)) { total += 1; dropped += 1; continue; }
  for (const [key, value] of Object.entries(wrapper)) {
    total += 1;
    if (key !== 'RegistryEntry' || !isObj(value)) { dropped += 1; continue; }
    // ...existing projection
  }
}
```

### WR-06: Unexpected errors in the proxy collapse into UPSTREAM_UNAVAILABLE with no logged cause

**File:** `server/handler.ts:101-102,139-145`
**Issue:** `projectRegistry(...)` runs outside `step()`. If it throws (for example a `ZodError` from `snapshotSchema.parse`, or a programming error), the `catch` in `handle` maps any non-`ProxyFailure` to `503 UPSTREAM_UNAVAILABLE`. The only log line is `{"code":"UPSTREAM_UNAVAILABLE"}`, with no error name and no upstream status. The user is told "Tricount no responde" while the real fault is the proxy's own projection. Operators have no signal to tell the two apart in Vercel logs.

**Fix:** Add a distinct code (for example `PROXY_INTERNAL`, 500) and log only the error class name, never the message, since a message could carry data:
```ts
console.error(JSON.stringify({ code, upstreamStatus, cause: error instanceof Error ? error.name : typeof error }));
```
At minimum, log `error.name` for non-`ProxyFailure` errors.

### WR-07: Registration that fails on a network error or timeout leaves a misleading PENDING file

**File:** `scripts/register.ts:40-41,58-72,89`
**Issue:** The output file is created exclusively before the POST. This is intentional, but only the "non-OK status" and "no device token" paths tell the user to delete the file. If `fetchFn` throws (timeout after 20 s, DNS, reset) or `response.json()` throws on a 200, the error propagates with just a generic message and the `# PENDING` file stays. The next run prints "Refusing to register... Registration is one-way: keep that file. Delete it only to register a NEW installation." That tells the user to keep a file that holds no credentials. The file may or may not correspond to a registration that actually reached Tricount, and the script cannot tell.

**Fix:** Catch any error after the file is created and log the same "Next step: delete {outPath} and run the registration again" guidance. In the EEXIST branch, read the file and, if it contains only the `# PENDING` marker, say that it is an incomplete registration and can be deleted.

### WR-08: Money is always formatted as euros even though the ledger carries a registry currency

**File:** `src/domain/format.ts:22-34`, `src/domain/normalize.ts:95-97`
**Issue:** `formatEur` hard-codes `currency: 'EUR'`. `normalize` sums only entries whose currency equals `snapshot.registry.currency`, and that value is carried as `Ledger.currency` but never consulted by the UI. If a tricount's base currency is not EUR, every amount and the total render with a euro sign. This is a silent mislabel, because the cents are correct but the unit is wrong.

**Fix:** Build the formatter from `ledger.currency` (cache `Intl.NumberFormat` per currency code), or show an explicit warning when `registry.currency !== 'EUR'`.

## Info

### IN-01: A login response with `UserPerson.id: null` yields user id 0

**File:** `server/upstream.ts:67-72`
**Issue:** The guard checks `person?.id === undefined`, so `null` passes. `Number(null)` and `Number('')` are `0`, which is finite, so the code builds `/v1/user/0/registry`. The result would be an upstream error mapped to UPSTREAM_AUTH or UNAVAILABLE rather than a clear "login response has no user".
**Fix:** Require `typeof person.id === 'number' || (typeof person.id === 'string' && person.id !== '')` before converting, and use `Number.isSafeInteger`.

### IN-02: `capture` prints individual rows and accepts the production credentials file

**File:** `scripts/capture.ts:219-223,331,345`
**Issue:** The header comment says console output is "aggregates only", but `log(JSON.stringify(summary))` includes `nearMidnight`: up to four real expenses' exact date and amount. If the script is run in an agent or CI session, that financial data lands in the transcript or log. The `--creds` flag also allows pointing the script at the production credentials file, which contradicts the D-17 "dev installation only" comment next to it.
**Fix:** Omit `nearMidnight` from the logged copy (keep it in `capture-summary.json`). Reject `--creds` paths not named `*.dev.env`, or drop the flag.

### IN-03: No HTTP security headers on the SPA

**File:** `vercel.json:1-4`
**Issue:** There are no `headers` rules. Responses carry no `Content-Security-Policy`, `X-Frame-Options` or `frame-ancestors`, or `Referrer-Policy`. React renders untrusted descriptions and names as text nodes, so there is no known XSS today. A CSP (`default-src 'self'`, plus `connect-src 'self'`) would still be cheap defense in depth, and clickjacking protection is free.
**Fix:** Add a `headers` entry for `/(.*)` with a CSP compatible with Vite's output, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`.

### IN-04: The cooldown `aria-label` replaces the button's accessible name

**File:** `src/features/expenses/Header.tsx:69-70`
**Issue:** While cooling down, `aria-label` is set to the long sentence "Espera unos segundos...", so assistive tech announces that sentence and no longer "Actualizar". The visible text and the accessible name diverge.
**Fix:** Drop the `aria-label`. Keep `title`, or use `aria-describedby` pointing at a visually hidden hint.

### IN-05: Generality without instantiation: `ENTRY_COUNT_MODE`

**File:** `src/domain/normalize.ts:12,155,162`
**Category:** necessity
**Issue:** `ENTRY_COUNT_MODE: 'rows' | 'expenses'` is a module constant with exactly one value. It is not read from config or an environment variable. Nothing sets the `'expenses'` mode, and every test asserts the `'rows'` behavior (`ledger.test.ts:140`). The `countingRows` computation and the `'expenses'` branch therefore never run in a different mode. This rests on judgment, because the comment frames the block as an editable policy, so it is Info.
**Fix:** Keep one behavior and delete the unused branch and filter. If a mode switch is wanted later, add it when a second behavior exists.

### IN-06: Unused fields on `Ledger`

**File:** `src/domain/normalize.ts:35-52,157-172`
**Issue:** `Ledger.memberNames`, `Ledger.currency`, `diagnostics.hiddenCount`, `statusCounts` and `kindCounts` are computed on every render but not read by any UI. App uses `query.data.members` directly. Only tests and the reconciliation test read these fields. This is dead surface in the public type. (`currency` becomes useful if WR-08 is fixed.)
**Fix:** Remove the unread fields, or keep them deliberately, such as `hiddenCount` for the reconciliation test, with a comment saying why.

### IN-07: Small tooling hazards

**File:** `package.json:21`, `tests/dev/devApi.test.ts:17`, `scripts/smoke.ts:128-140`
**Issue:**
- `hooks:install` writes `pre-commit` with `>`, silently replacing any existing hook.
- The dev API test calls `mkdirSync('.private', { recursive: true })` with default permissions. If it creates the directory first, it ends up 755, while `register.ts` later requests 700 for a directory that already exists.
- `smoke.ts` interpolates the token from the creds file into the query string without checking `TOKEN_PATTERN`. A stray character gives a confusing 400 case failure instead of a clear message.

**Fix:** Refuse to overwrite an existing non-GSD hook, or append to it. Create the directory with `mode: 0o700` in the test. Check `isValidToken(token)` in `smoke.ts` `main`.

---

_Reviewed: 2026-12-30T12:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
