---
phase: 01-live-tricount-expenses
plan: 04
subsystem: api
tags: [vercel-function, proxy, session, single-flight, tricount, registration, capture, smoke, bundle-scan, vitest]

requires:
  - phase: 01-live-tricount-expenses
    provides: "Plans 01-02 and 01-03: createProxy gate, upstream login/registry calls, projectRegistry, dev API and the gate/projection test net"
provides:
  - "scripts/register.ts: one-time installation registration; wx-created mode-600 credentials file before the one-way POST, refuses when the file exists, prints only path, variable names and next steps"
  - "scripts/capture.ts: user-run spike capture from the dev credentials file to redacted raw, snapshot, candidates and aggregate summary files under .private/ (mode 600)"
  - "server/session.ts: module-memory session with shared in-flight login and refresh 24 h before expiry"
  - "server/handler.ts: 30 s per-token snapshot cache with in-flight dedupe (D-21), re-login once and retry once on 401/403, full upstream status table"
  - "scripts/smoke.ts and scripts/check-bundle.ts: deployed lock-down matrix and dist/ secret scan, neither prints a secret"
  - "npm scripts register, capture, smoke, check:bundle"
affects: [01-05, 01-06, 01-07]

actuals:
  tokens: 28500
  basis: touched
  tasks: 3
  commits: 5
plan_head_before: 6a4397890f71e8e7d1b1bbfce26def9feac24d39
plan_head_after: 1ff1749166723b62df483154224439f1506af3b0

tech-stack:
  added: []
  patterns:
    - "Scripts are runnable under Node 24 type stripping, import server code with explicit .ts specifiers, and only run their CLI when process.argv[1] is the script itself"
    - "Secret-handling scripts take injected fetch/log and are tested end to end with a recording stub upstream, asserting absent secrets in logs and files"
    - "Upstream failures are classified once (ProxyFailure with HTTP status and error code); the body carries only the code, the log line code plus upstream status"
    - "Per-token promise cache: the entry is stored synchronously so concurrent callers share one load, and removed when it rejects"

key-files:
  created:
    - scripts/register.ts
    - scripts/capture.ts
    - scripts/smoke.ts
    - scripts/check-bundle.ts
    - server/session.ts
    - tests/scripts/pipeline.test.ts
    - tests/scripts/tools.test.ts
    - tests/server/proxy.test.ts
  modified:
    - server/handler.ts
    - server/upstream.ts
    - package.json

key-decisions:
  - "Session and cache are created lazily inside createProxy, so createProxy and ProxyDeps keep their signatures (plan 01-06 and src/App.dom.test.tsx unchanged)"
  - "fetchRegistry takes Pick<Session, 'token' | 'userId'> so the session manager's own Session type (with expiresAtMs) can be passed without a second login type"
  - "A login 400 maps to UPSTREAM_AUTH but a registry 400 maps to UPSTREAM_UNAVAILABLE; 422 and 429 map the same in both phases"
  - "Capture's near-midnight sample is the 4 entries closest to 00:00 within one hour either side, printed as date and amount only"

patterns-established:
  - "TDD for infrastructure: failing test commit, then feat commit, mutation-checked (removing the single-flight guard fails the different-token concurrency test)"
  - "Smoke and bundle tools report labels, statuses and counts only; needle values never reach output"

requirements-completed: [DATA-04, DATA-06, DATA-07]

coverage:
  - id: D1
    description: "npm run register writes TRICOUNT_APP_ID and TRICOUNT_DEVICE_TOKEN to a new mode-600 file, prints no credential, refuses (zero network calls) when the file exists, and leaves a PENDING file when the registration fails"
    requirement: DATA-07
    verification:
      - kind: integration
        ref: "tests/scripts/pipeline.test.ts#register"
        status: pass
    human_judgment: false
  - id: D2
    description: "npm run capture turns the dev credentials file into redacted raw, snapshot, candidates and aggregate-summary files (mode 600) with normalizer-consistent candidate totals and no identifying value in files or logs"
    verification:
      - kind: integration
        ref: "tests/scripts/pipeline.test.ts#register then capture (stub upstream)"
        status: pass
      - kind: unit
        ref: "tests/scripts/pipeline.test.ts#summarizeRegistry and redactEnvelope"
        status: pass
    human_judgment: false
  - id: D3
    description: "The proxy reuses one upstream session, shares one login and one registry GET between concurrent requests, serves repeat reads within 30 s from the per-token cache, and re-logs in when less than a day of session is left"
    requirement: DATA-04
    verification:
      - kind: unit
        ref: "tests/server/proxy.test.ts#concurrency and cache (D-21)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A 401/403 on the registry read triggers exactly one re-login and one retry, then 502 UPSTREAM_AUTH, never looping"
    requirement: DATA-04
    verification:
      - kind: unit
        ref: "tests/server/proxy.test.ts#re-login once"
        status: pass
    human_judgment: false
  - id: D5
    description: "Upstream failures map to the documented codes (422, 429 without retry or caching, auth, 5xx, network, timeout) and every upstream call carries an abort signal"
    requirement: DATA-06
    verification:
      - kind: unit
        ref: "tests/server/proxy.test.ts#status mapping (DATA-06)"
        status: pass
      - kind: unit
        ref: "tests/server/proxy.test.ts#upstream request shape"
        status: pass
    human_judgment: false
  - id: D6
    description: "TRICOUNT_USER_AGENT overrides the User-Agent of every upstream call, with the code default otherwise"
    requirement: DATA-07
    verification:
      - kind: unit
        ref: "tests/server/proxy.test.ts#sends TRICOUNT_USER_AGENT on every upstream request when it is set"
        status: pass
      - kind: unit
        ref: "tests/server/gate.test.ts#sends the default User-Agent when TRICOUNT_USER_AGENT is unset"
        status: pass
    human_judgment: false
  - id: D7
    description: "No credential, session token, share token or upstream host appears in any response, header or console.error argument across all failure scenarios"
    verification:
      - kind: unit
        ref: "tests/server/proxy.test.ts#leak check"
        status: pass
    human_judgment: false
  - id: D8
    description: "npm run smoke runs the deployed lock-down matrix without printing the token, and npm run check:bundle fails on upstream markers or credential values without printing them"
    verification:
      - kind: unit
        ref: "tests/scripts/tools.test.ts"
        status: pass
      - kind: other
        ref: "npm run check:bundle prints 'clean (3 files, 4 needles)' and exits 0"
        status: pass
    human_judgment: false
  - id: D9
    description: "Concurrent requests on different Vercel function instances each log in with the device token and all succeed (re-login does not invalidate earlier sessions)"
    verification: []
    human_judgment: true
    rationale: "A property of Tricount's live API (verified live 2026-12-29), not reproducible in unit tests; plan 01-05 exercises the deployed function"

duration: 5min
completed: 2026-12-29
status: complete
---

# Phase 1 Plan 04: Registration, capture, hardened proxy and deploy checks Summary

**One-time registration and spike-capture scripts proven against a stub upstream, a proxy that logs in once per session and dedupes reads (30 s per-token cache, re-login once on 401/403, full 422/429/auth/unavailable mapping), and `npm run smoke` / `npm run check:bundle` for the deployment, none of which print a secret.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-29T16:03:53Z
- **Completed:** 2026-12-29T16:09:00Z
- **Tasks:** 3
- **Files modified:** 11 (8 created, 3 modified)

## Accomplishments

- `npm run register` registers the app's own installation once: the credentials file is created with `wx` and mode 600 before the one-way POST, a second run is refused without any network call, and the console shows only the path, the two variable names and next steps.
- `npm run capture` reads only the dev credentials file and writes redacted raw, snapshot, candidates and aggregate summary files (mode 600) under `.private/`. Candidate totals follow the same counting rules as the plan 01-07 normalizer, with literals computed by hand in the test (ACTIVE: 91 850 cents over 6 expenses).
- The proxy keeps one session per instance (refreshed 24 h before expiry), shares one in-flight login between all requests, and answers repeat reads within 30 s from a per-token cache (D-21). A registry 401/403 gives exactly one re-login and one retry, then 502 `UPSTREAM_AUTH`.
- Upstream failures map to stable codes: 422 gives 502 `UPSTREAM_CLIENT_OUTDATED`, 429 gives 503 `UPSTREAM_RATE_LIMITED` (never retried, never cached), 5xx, network errors and timeouts give 503 `UPSTREAM_UNAVAILABLE`.
- `npm run smoke` runs the deployed lock-down matrix (405, 400, 400, 403, 200 twice) with header checks; `npm run check:bundle` builds, then scans `dist/` for the upstream host, `X-Bunq`, endpoint and credential markers plus every credential and allowlisted token value, printing labels only.

## Task Commits

1. **Task 1: Tracer, registration to credentials file to capture to local fixture** - `294e4ca` (feat)
2. **Task 2: Proxy session reuse, single-flight, re-login once, status mapping** - `dc6b519` (test, RED, 12 of 19 failing), `39c0cc3` (feat, GREEN)
3. **Task 3: Deployment checks, smoke and bundle scan** - `d73012e` (test, RED, module missing), `1ff1749` (feat, GREEN)

**Plan metadata:** recorded in the docs commit that follows this SUMMARY.

## Files Created/Modified

- `scripts/register.ts` - one-time registration (node built-ins only)
- `scripts/capture.ts` - `summarizeRegistry`, `redactEnvelope`, `capture`
- `scripts/smoke.ts` - `runSmoke` and CLI
- `scripts/check-bundle.ts` - `scanPaths`, `collectFiles` and CLI
- `server/session.ts` - `createSessionManager`, `Session`
- `server/handler.ts` - cache, `ProxyFailure` classification, retry-once flow
- `server/upstream.ts` - `fetchRegistry` accepts a `{ token, userId }` session
- `tests/scripts/pipeline.test.ts`, `tests/scripts/tools.test.ts`, `tests/server/proxy.test.ts`
- `package.json` - `register`, `capture`, `smoke`, `check:bundle`

## Decisions Made

- Session manager and snapshot cache are created lazily inside `createProxy`, so `createProxy` / `ProxyDeps` are unchanged for plan 01-06 and the dom tests.
- A login 400 maps to `UPSTREAM_AUTH` while a registry 400 is "unavailable"; 422 and 429 map identically in both phases.
- Failures are never cached, including 404 and 429: the next request reaches upstream again.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical security hardening] check-bundle failed open (post-plan follow-up from security review)**
- **Found during:** automated security review after plan completion
- **Issue:** `scripts/check-bundle.ts` skipped missing credential files, so with none present it loaded zero secret needles and still printed `clean (` and exited 0. In `--secrets-only` mode, arguments before the flag were ignored, no paths was accepted, and a run that scanned 0 files printed `clean (0 files, ...)`.
- **Fix:** all non-flag arguments are paths wherever they sit; `--secrets-only` without paths is a usage error; a nonexistent path, zero scanned files, or zero secret needles exits non-zero (the last names the absent credential files / empty variable names, never a value). New explicit opt-in `--markers-only` (dist/ mode only) scans the generic upstream markers without credentials and prints `clean (markers only: credential values NOT checked; N files, M needles)`; combining it with `--secrets-only` is a usage error. `scanPaths`, `collectFiles` and label-only output are unchanged.
- **Files modified:** scripts/check-bundle.ts, tests/scripts/tools.test.ts
- **Commits:** 36c541e (RED tests), f9bd7b3 (fix)
- **Consequence:** `npm run check:bundle` now requires the credential files (`.private/tricount-creds.env` and/or `.private/tricount-creds.dev.env`), available after plan 01-05; until then it fails closed. `node scripts/check-bundle.ts --markers-only` after `vite build` passes without credentials. The earlier "check:bundle exit 0" evidence in this summary reflects the pre-fix behaviour.
- **Second follow-up (partial credentials, security review of f9bd7b3):** the zero-needle guard still failed open when SOME credentials loaded: with only `TRICOUNT_APP_ID` set (or one file absent) the script scanned with the needles it had and printed an unqualified `clean (`, so the device token was never checked. Fix: for every mode that checks secrets (default dist/ and `--secrets-only`) both credential files must exist, each must hold a non-empty `TRICOUNT_APP_ID` and `TRICOUNT_DEVICE_TOKEN`, and `TRICOUNT_ALLOWED_TOKENS` must yield at least one token across the two files (required in at least one, not each). Any violation exits 2 and lists EVERY problem (file + variable name, never a value) plus a hint (`npm run register`, add `TRICOUNT_ALLOWED_TOKENS` to the dev file, or `--markers-only` for dist/); `clean (` is never printed alongside a problem. `--markers-only`, argument handling, usage/missing-path/zero-file errors, label-only output and the `scanPaths`/`collectFiles` exports are unchanged. Commits: 583eb5d (RED tests), cbe3011 (fix).
- **Required credential layout (from 01-05 Task 1):** `.private/tricount-creds.env` (production, written by `npm run register`: `TRICOUNT_APP_ID`, `TRICOUNT_DEVICE_TOKEN`) and `.private/tricount-creds.dev.env` (`npm run register -- --out .private/tricount-creds.dev.env`, then the user adds `TRICOUNT_ALLOWED_TOKENS=<token>`). After 01-05 Task 1 steps 3-5 the layout is complete; the check-bundle runs in 01-05 Task 2 and 01-07 come after that task, so they pass given a clean target.

Otherwise the plan was executed as written. One internal typing adjustment, allowed by the plan's "adjust internals if tests demand it": `fetchRegistry`'s session parameter became `Pick<Session, 'token' | 'userId'>` (backward compatible), and `scripts/capture.ts` still works unchanged against it.

## Issues Encountered

- A macOS `sed -i` call failed once (BSD syntax) and was replaced by an Edit; nothing else.
- `scripts/register.ts` generates an RSA-2048 key, below the 3072-bit guidance a security hook flagged. This is dictated by the upstream API contract (registration verified live with PKCS1 RSA-2048) and the private key is generated, never stored, and never used for signing; kept as specified.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or trust-boundary file access beyond the plan's threat model (T-01-09 to T-01-15 are covered by `pipeline.test.ts`, `proxy.test.ts` and `tools.test.ts`).

## User Setup Required

None in this plan. Plan 01-05 is where the user runs `npm run register` and `npm run capture` against the live API.

## Next Phase Readiness

- The user can run `npm run register` and `npm run capture` in plan 01-05 knowing both are proven against a stub upstream.
- Plan 01-06 (same wave) does not touch these files. Plan 01-07's normalizer must keep the counting rules that `summarizeRegistry` mirrors (NORMAL, registry currency, uuid + date + amount, money pattern `^-?\d+(\.\d{1,2})?$`).
- `.planning/config.json` (modified) and `.planning/state.json` (untracked) are orchestrator-owned and were not staged.

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-29*

## Self-Check: PASSED

- Files exist: scripts/register.ts, scripts/capture.ts, scripts/smoke.ts, scripts/check-bundle.ts, server/session.ts, tests/scripts/pipeline.test.ts, tests/scripts/tools.test.ts, tests/server/proxy.test.ts
- Commits 294e4ca, dc6b519, 39c0cc3, d73012e, 1ff1749 are ancestors of HEAD
- All task acceptance criteria re-run and passing (greps, `check:bundle` prints `clean (3 files, 4 needles)`)
- Plan verification: `npx vitest run` (9 files, 97 tests), `npm run typecheck`, `npm run lint`, `npm run check:bundle` exit 0; `git ls-files -- .private` prints nothing
- `gsd-tools query uat.classify-coverage` accepts the coverage block (9 deliverables)
