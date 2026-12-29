---
phase: 01-live-tricount-expenses
plan: 03
subsystem: testing
tags: [vite-plugin, dev-server, vitest, proxy-gate, allowlist, zod, tricount]

requires:
  - phase: 01-live-tricount-expenses
    provides: "Plan 01-02 tracer: createProxy gate, projectRegistry, parseTricountInput, api/tricount.ts entry, synthetic registry fixture"
provides:
  - "vite.config.ts tricountDevApi(): dev-only /api/tricount from .private/snapshot.json or the committed synthetic snapshot; TRICOUNT_LIVE=1 runs the real handler with the dev credentials file (D-17)"
  - "server.fs.deny hardening so the dev server never serves .private/ (credentials, real snapshot)"
  - "tests/fixtures/synthetic-snapshot.json: projection baseline and default local dev data"
  - "tests/server/gate.test.ts, project.test.ts, tests/api/tricount.test.ts, tests/domain/token.test.ts, tests/dev/devApi.test.ts: regression net under the allowlist gate, projection, deployed entry and token parser"
affects: [01-04, 01-05, 01-06, 01-07]

actuals:
  tokens: 60000
  tasks: 2
  commits: 2
plan_head_before: d05b159669aa3022f1e034c87cb15482a53004ad
plan_head_after: 79390163f33dbe74cd22a22492e4978a373df619

tech-stack:
  added: []
  patterns:
    - "Fixture and file-reading code lives only in vite.config.ts (apply: 'serve'); api/ and server/ stay free of node:fs"
    - "Gate tests use a counting upstream stub and assert zero upstream calls for every rejection, through createProxy and through the deployed entry"
    - "api/tricount.ts is tested via vi.stubEnv + vi.spyOn(globalThis, 'fetch') + vi.resetModules + dynamic import, because the entry captures env and fetch at module load"
    - "Dev-server tests boot a real Vite server on an ephemeral port (server.port 0) and fetch it"

key-files:
  created:
    - tests/fixtures/synthetic-snapshot.json
    - tests/dev/devApi.test.ts
    - tests/server/gate.test.ts
    - tests/server/project.test.ts
    - tests/api/tricount.test.ts
    - tests/domain/token.test.ts
  modified:
    - vite.config.ts

key-decisions:
  - "Dev API fixture mode prefers .private/snapshot.json (real data, git-ignored) over the committed synthetic snapshot; live mode needs the explicit TRICOUNT_LIVE=1 switch"
  - "server.fs.deny restates all of Vite 8.4.6's defaults and adds '**/.private/**', because setting deny replaces the defaults"
  - "Task 2 characterised existing 01-02 code and found no defect, so no source file outside the tests changed"

requirements-completed: [DATA-03, DATA-05]

coverage:
  - id: D1
    description: "npm run dev serves /api/tricount from the synthetic snapshot by default (no credentials, no upstream call) and the paste box loads it"
    requirement: DATA-05
    verification:
      - kind: integration
        ref: "tests/dev/devApi.test.ts#serves a schema-valid snapshot with no-store caching and no credentials"
        status: pass
      - kind: manual_procedural
        ref: "npm run dev, paste https://tricount.com/tSYNTH12345: shows 'Casa (sintético)' and '12 movimientos' (user-approved tracer gate)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Dev server refuses to serve .private/ (credentials, real snapshot) while serving other project files"
    verification:
      - kind: integration
        ref: "tests/dev/devApi.test.ts#refuses to serve files under .private/ while still serving other project files"
        status: pass
    human_judgment: false
  - id: D3
    description: "TRICOUNT_LIVE=1 live mode runs the real handler with the dev installation's credentials file only"
    verification: []
    human_judgment: true
    rationale: "Needs the real dev installation credentials and a live upstream call; not exercised by automated tests and not run in this plan"
  - id: D4
    description: "Proxy gate: 405 with Allow GET, 400 for malformed or extra or repeated params, 403 non-allowlisted, 500 fail-closed on empty allowlist or missing credentials, all with zero upstream calls"
    requirement: DATA-03
    verification:
      - kind: unit
        ref: "tests/server/gate.test.ts#proxy gate (method and query shape, allowlist (fail closed))"
        status: pass
    human_judgment: false
  - id: D5
    description: "Happy-path response contract: 200, private no-store, no CORS header, schema-valid snapshot, no credential or alias pointer in body or headers, correct upstream login and registry requests, User-Agent default and override, 404 on empty registry"
    requirement: DATA-03
    verification:
      - kind: unit
        ref: "tests/server/gate.test.ts#proxy gate (happy path, upstream requests)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Projection to the slim snapshot: matches the committed baseline, amounts stay upstream decimal strings, payer resolved for flat and nested owners, member name fallback, redaction, dropped count, empty registry"
    requirement: DATA-05
    verification:
      - kind: unit
        ref: "tests/server/project.test.ts#projectRegistry"
        status: pass
    human_judgment: false
  - id: D7
    description: "Deployed entry api/tricount.ts rejects non-allowlisted, malformed and unconfigured requests with zero upstream calls"
    requirement: DATA-03
    verification:
      - kind: unit
        ref: "tests/api/tricount.test.ts#deployed entry api/tricount.ts"
        status: pass
    human_judgment: false
  - id: D8
    description: "parseTricountInput accepts bare tokens and tricount.com links (case preserved) and rejects foreign or look-alike hosts and short tokens"
    requirement: DATA-03
    verification:
      - kind: unit
        ref: "tests/domain/token.test.ts#parseTricountInput"
        status: pass
    human_judgment: false

duration: 10min
completed: 2026-12-29
status: complete
---

# Phase 1 Plan 03: Dev fixture API and gate/projection test net Summary

**Dev-only `/api/tricount` served from a fabricated snapshot (live mode opt-in via `TRICOUNT_LIVE=1`, `.private/` never servable), plus 56 node tests pinning the fail-closed allowlist gate, the slim projection, the deployed entry and the token parser.**

## Performance

- **Duration:** 10 min of executor time (the human tracer gate wait is excluded from the work)
- **Started:** 2026-12-29T15:51:53Z
- **Completed:** 2026-12-29T16:02:00Z
- **Tasks:** 2
- **Files modified:** 7 (1 modified, 6 created)

## Accomplishments

- `npm run dev` gives the full local stack on fabricated data with no credentials and no upstream calls (D-17). The user ran it, pasted `https://tricount.com/tSYNTH12345` and saw "Casa (sintético)" with "12 movimientos".
- Live mode is opt-in (`TRICOUNT_LIVE=1`), loads only `.private/tricount-creds.dev.env`, and the plugin is `apply: 'serve'` so it never reaches the build.
- The allowlist gate (the access gate of the whole app) is pinned: every rejected, malformed, extra-parameter, unconfigured or non-GET request is asserted to cause zero upstream calls, through `createProxy` and through `api/tricount.ts`.
- The projection is pinned against the committed synthetic snapshot, with amounts proven to cross as the upstream decimal strings and redaction proven (no pointer, email or attachment).

## Task Commits

1. **Task 1: Tracer, dev-only /api/tricount from a fixture, live mode opt-in** - `8509f70` (feat)
2. **Task 2: Gate, projection, deployed entry and token parser tests** - `7939016` (test)

**Plan metadata:** recorded in the docs commit that follows this SUMMARY.

## Files Created/Modified

- `vite.config.ts` - `tricountDevApi()` plugin and `server.fs.deny` hardening
- `tests/fixtures/synthetic-snapshot.json` - `projectRegistry(synthetic registry, '2026-12-01T10:00:00.000Z')`, fabricated
- `tests/dev/devApi.test.ts` - real Vite dev server: fixture mode 200 + schema, and `.private/` is refused
- `tests/server/gate.test.ts` - gate, status, header, leak and upstream-request matrix (26 tests)
- `tests/server/project.test.ts` - projection rules and redaction
- `tests/api/tricount.test.ts` - deployed entry, zero upstream calls
- `tests/domain/token.test.ts` - `parseTricountInput` table

## TDD Notes (Task 2)

Task 2 characterises plan 01-02 code that already existed, so the RED step was an expected **unexpected green**: all new tests passed on first run (61 tests total across the node and dom projects), and no defect in server/*.ts, shared/*.ts or src/domain/token.ts surfaced. There was therefore no failing run to feed `check tdd-red-evidence`, and no GREEN or REFACTOR commit exists (this plan is `type: execute`, not `type: tdd`, so the plan-level gate does not apply).

To show the tests are not vacuous, five mutations were applied to the source and reverted, each caught:

| Mutation | Result |
|----------|--------|
| remove the 403 allowlist check in server/handler.ts | 3 tests failed |
| remove the empty-allowlist 500 in server/handler.ts | 5 tests failed |
| stop dropping entries without a uuid in server/project.ts | 3 tests failed |
| remove the host check in src/domain/token.ts | 2 tests failed |
| coerce amount.value through Number() in server/project.ts | 3 tests failed |

`git status` after the mutations showed no change to any source file.

## Decisions Made

- Fixture mode reads `.private/snapshot.json` first so real data can be used locally without being committed; the committed fallback is the synthetic snapshot.
- Task 2 did not touch source files: the `server/project.ts` regeneration trigger for the fixture did not fire.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical security hardening] Dev server `fs.deny` so `.private/` cannot be served**
- **Found during:** Task 1 (orchestrator-flagged hardening)
- **Issue:** The dev plugin and the plan's `.private/` convention put credentials and a real snapshot inside the Vite project root, where the dev server could serve them over HTTP (`/.private/...`, `/@fs/...`).
- **Fix:** Added `server.fs.deny` to `vite.config.ts`. Setting `deny` replaces Vite's defaults, so Vite 8.4.6's real defaults (`.env`, `.env.*`, `*.{crt,pem,key,p12,pfx,cer,der}`, `.npmrc`, `.yarnrc.yml`, `**/.git/**`) are all kept, plus `**/.private/**`. Proven by `tests/dev/devApi.test.ts` (writes a probe file under `.private/`, expects >= 400 for four URL shapes, with a served-file control; mutation-checked).
- **Files modified:** vite.config.ts, tests/dev/devApi.test.ts
- **Verification:** `npx vitest run --project node tests/dev/devApi.test.ts` passes
- **Committed in:** 8509f70 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 missing critical security hardening)
**Impact on plan:** Security-relevant and needed for the plan's own T-01-28 mitigation. No scope creep, no source file under api/ or server/ touched.

## Issues Encountered

- Biome flagged `noUnsafeOptionalChaining` on `(call.init?.headers as Record<...>)['User-Agent']` in gate.test.ts; replaced by a small `sentHeaders(call)` helper.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or trust-boundary file access beyond the plan's threat model (T-01-28 live mode, T-01-29 gate regression, T-01-30 committed fixtures are all covered).

## User Setup Required

None. Live mode (`TRICOUNT_LIVE=1`) additionally needs the dev installation credentials at `.private/tricount-creds.dev.env` (git-ignored); it was not exercised here.

## Next Phase Readiness

- Plan 01-04 can harden the proxy (session reuse, full upstream status table) with the gate, headers, projection and entry tests as a safety net; `npx vitest run` should stay in its verify.
- The upstream 503 mapping in `server/handler.ts` is deliberately still a single `UPSTREAM_UNAVAILABLE` branch and is not pinned by these tests, since plan 01-04 changes it.
- `.planning/config.json` (modified) and `.planning/state.json` (untracked) are orchestrator-owned and were not staged.

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-29*

## Self-Check: PASSED

- Files exist: vite.config.ts, tests/fixtures/synthetic-snapshot.json, tests/dev/devApi.test.ts, tests/server/gate.test.ts, tests/server/project.test.ts, tests/api/tricount.test.ts, tests/domain/token.test.ts
- Commits 8509f70 and 7939016 are ancestors of HEAD
- `npm run lint`, `npm run typecheck` and `npx vitest run` (6 files, 61 tests) exit 0
