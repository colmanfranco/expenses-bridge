---
phase: 01-live-tricount-expenses
plan: 02
subsystem: api
tags: [vercel-function, proxy, zod, react, tanstack-query, vitest, tricount]

requires:
  - phase: 01-live-tricount-expenses
    provides: "Plan 01-01 scaffold: Vite 8 + React 19 + TS 7 toolchain, Vitest node/dom projects, Biome, D-14 pre-commit gate"
provides:
  - "shared/snapshot.ts: Snapshot v1 zod contract, ERROR_CODES, errorBodySchema shared by proxy and browser"
  - "shared/token.ts: single TOKEN_PATTERN used by browser and server"
  - "server/handler.ts createProxy({env, fetch, now}): fail-closed gate (405, params, regex, allowlist, config) then login and registry read"
  - "server/upstream.ts: the only two upstream calls (device-token login, registry GET) against a constant host"
  - "server/project.ts: tolerant raw registry to Snapshot projection with dropped-entry counting and output guard"
  - "api/tricount.ts: Vercel Node Web-fetch handler, resolving its .ts imports under plain Node 24"
  - "Paste box, token parser, fetchSnapshot and Spanish error copy; App shows title and entry count"
  - "tests/fixtures/synthetic-registry.json (fabricated, committed) and an in-process end-to-end dom test harness"
affects: [01-03, 01-04, 01-05, 01-06, 01-07]

actuals:
  tokens: 70000
  tasks: 2
  commits: 3
plan_head_before: 1e66c248c407d33ed28b8a94a165e1eeb02d643c
plan_head_after: 43d2ed256c1bd6d01ba2c0f307b88076f7e18dd6

tech-stack:
  added: []
  patterns:
    - "Proxy deps injection: createProxy({ env, fetch, now }); server/ never reads process.env, only api/ wires it"
    - "Gate order cheapest first and fail closed: method, exactly one token param, regex, allowlist (before any upstream call), credentials"
    - "Error bodies are exactly { error: { code } }; the log line carries code and upstream status only"
    - "Tolerant extraction of the raw upstream payload, zod validation only on the projected output"
    - "In-process e2e dom test: global fetch stub routes /api/tricount to proxy.handle, upstream is a counting stub"

key-files:
  created:
    - shared/token.ts
    - shared/snapshot.ts
    - server/config.ts
    - server/upstream.ts
    - server/project.ts
    - server/handler.ts
    - api/tricount.ts
    - src/domain/token.ts
    - src/data/fetchSnapshot.ts
    - src/i18n/es.ts
    - src/features/setup/PasteBox.tsx
    - src/App.dom.test.tsx
    - tests/fixtures/synthetic-registry.json
  modified:
    - src/App.tsx

key-decisions:
  - "Snapshot v1 stays minimal (title, currency, members, entries with string amounts, diagnostics); enum-like fields are plain strings so unknown upstream values survive"
  - "Any error after the credentials check maps to 503 UPSTREAM_UNAVAILABLE in this plan; plan 01-04 adds session reuse and the full status table"
  - "Re-submitting the same token after a failed load calls query.refetch() because the query key does not change"

patterns-established:
  - "Relative imports carry explicit .ts/.tsx extensions; server, shared and api code uses erasable TypeScript only (confirmed: api/tricount.ts runs under plain Node 24)"
  - "Dom tests under vitest without globals need an explicit cleanup() in afterEach"

requirements-completed: [DATA-01, DATA-02, DATA-03, DATA-05]

coverage:
  - id: D1
    description: "Pasting a tricount link or bare token and pressing Cargar loads the tricount through GET /api/tricount and shows its title and entry count"
    requirement: DATA-02
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(a) loads the allowlisted tricount and shows its title and entry count"
        status: pass
    human_judgment: false
  - id: D2
    description: "A well-formed token outside TRICOUNT_ALLOWED_TOKENS is rejected by the proxy before any upstream call, and the UI tells the user to add it to TRICOUNT_ALLOWED_TOKENS and redeploy"
    requirement: DATA-03
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(b) tells the user a token outside the allowlist is not authorized, without calling upstream"
        status: pass
    human_judgment: false
  - id: D3
    description: "Input that is neither a tricount link nor a token shows the Spanish malformed-link message and makes no network request"
    requirement: DATA-01
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(c) tells the user a malformed link is not a Tricount link, without any request"
        status: pass
    human_judgment: false
  - id: D4
    description: "api/tricount.ts resolves its .ts imports under plain Node 24 and answers 400 INVALID_TOKEN for token=bad"
    requirement: DATA-02
    verification:
      - kind: other
        ref: "node --input-type=module -e \"const m = await import('./api/tricount.ts'); ...\" (Task 1 verify one-liner, exit 0)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The proxy answers with a Snapshot checked by snapshotSchema.parse and the browser accepts it only after snapshotSchema.safeParse"
    requirement: DATA-05
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(a) loads the allowlisted tricount and shows its title and entry count"
        status: pass
    human_judgment: false
  - id: D6
    description: "Every proxy error code other than the allowlist and malformed-link cases maps to its fixed Spanish message with a concrete fix hint"
    verification: []
    human_judgment: true
    rationale: "The copy map is exercised only for TOKEN_NOT_ALLOWED and MALFORMED_INPUT; the remaining strings are quoted from the plan and need a read-through by a Spanish speaker. Plans 01-03 and 01-04 add proxy-side status tests."

duration: 14min
completed: 2026-12-29
status: complete
---

# Phase 1 Plan 02: Tracer Summary

**Read-only Tricount proxy chain (fail-closed allowlist gate, device-token login, registry read, slim zod-checked snapshot) behind `GET /api/tricount?token=`, plus a Spanish paste box that shows the tricount title and entry count, proven end to end in-process**

## Performance

- **Duration:** about 14 min (start time was not captured at launch; estimated from the first and last tool timestamps)
- **Completed:** 2026-12-29T15:51Z
- **Tasks:** 2 (Task 1 tracer, Task 2 TDD)
- **Files modified:** 14 (13 created, 1 modified)

## Accomplishments
- Proxy chain `api/tricount.ts` -> `server/handler.ts` -> `server/upstream.ts` -> `server/project.ts` with the plan's gate order; the allowlist is checked before any upstream call and an empty allowlist fails closed with 500 `PROXY_NOT_CONFIGURED`.
- One Snapshot contract in `shared/snapshot.ts` used by the proxy output guard and by the browser `safeParse`; one token pattern in `shared/token.ts` used by both sides.
- Paste box (D-01) with link/bare-token parsing, loading state, and Spanish messages for the malformed-link, not-authorized (D-04) and every other proxy error code (D-08).
- Synthetic registry fixture (fabricated, committed) covering both owner shapes, income, balance, inactive/settled/unknown statuses, USD entry, an uuid-less entry (dropped), an attachment, a month boundary and two equal-amount same-date entries.
- In-process end-to-end dom test with three cases: (a) allowlisted load, (b) non-allowlisted token with 0 upstream calls, (c) malformed input with 0 fetch calls.

## Task Commits

1. **Task 1: Tracer - paste a Tricount link and see title and entry count through the proxy** - `cdc0e52` (feat)
2. **Task 2: Spanish messages (TDD)**
   - RED - `9722d17` (test)
   - GREEN - `43d2ed2` (feat)
   - REFACTOR - none needed

**Tracer feedback gate:** the Task 1 `<verify>` (typecheck, lint, dom test, build, Node one-liner) was re-run end to end before expansion and passed (`NODE_OK 400 {"error":{"code":"INVALID_TOKEN"}}`); no `gate="blocking-human"` was declared. Logged: tracer verified end-to-end, expanding.

**Plan metadata:** committed separately (docs: complete plan)

## Task 2 TDD record

- **RED:** cases (b) and (c) added to `src/App.dom.test.tsx`. Evidence run: `DEBUG_PRINT_LIMIT=0 COLORS=false NO_COLOR=1 npx vitest run --project dom src/App.dom.test.tsx --reporter=tap-flat`, exit 1, `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`, format tap). Semantic assessment: the target test (b) ran and failed on the planned assertion (`expected '' to contain 'TRICOUNT_ALLOWED_TOKENS'`, no error UI existed); (c) failed the same way; (a) passed. No syntax, import or fixture fault. The evidence file lives under the git-ignored `.gsd/tdd-evidence/01-02/`.
- **GREEN:** `errorMessage(code)` in `src/i18n/es.ts`, `error` prop plus local malformed-link message in `PasteBox`, error wiring in `App`. All 3 cases pass.
- **REFACTOR:** none.

## Files Created/Modified
- `shared/token.ts`, `shared/snapshot.ts` - token pattern; Snapshot v1 schema, error-code list, error body schema
- `server/config.ts` - default User-Agent, allowlist and credential readers (env injected)
- `server/upstream.ts` - constant host, headers, envelope merge, `login`, `fetchRegistry`, 10 s timeouts
- `server/project.ts` - tolerant registry projection with `diagnostics.dropped` counting
- `server/handler.ts` - `createProxy` gate and read path, JSON headers, no CORS
- `api/tricount.ts` - Vercel Web-fetch entry
- `src/domain/token.ts`, `src/data/fetchSnapshot.ts`, `src/i18n/es.ts` - parsing, fetch + validation, Spanish copy
- `src/features/setup/PasteBox.tsx`, `src/App.tsx` - paste box and the title/entry-count view
- `src/App.dom.test.tsx`, `tests/fixtures/synthetic-registry.json` - e2e test harness and fixture

## Decisions Made
- Followed the plan's Snapshot v1 shape exactly (it matches RESEARCH.md Pattern 4).
- The upstream field names were confirmed against `client.py` before writing `upstream.ts` and `project.ts` (login body, `Token`/`UserPerson`/`TokenDevice` merge by key, `memberships` and `all_registry_entry` wrappers, `membership_owned` dict whose first value carries the payer uuid).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Dom tests leaked DOM between cases**
- **Found during:** Task 2 (RED run)
- **Issue:** Vitest runs without globals, so Testing Library does not auto-clean; case (a)'s rendered title stayed in the document while case (b) ran.
- **Fix:** `cleanup()` in `afterEach` of the test file.
- **Files modified:** `src/App.dom.test.tsx`
- **Committed in:** `9722d17` (RED commit)

**2. [Rule 3 - Blocking] RED report was not machine-classifiable**
- **Found during:** Task 2 (RED evidence)
- **Issue:** Testing Library's multi-line element errors (DOM dump) made the TAP report malformed for `gsd_run check tdd-red-evidence`.
- **Fix:** tests read the alert through a plain `alertText()` helper and `vi.waitFor`, so a failing assertion is a single-line `expected '' to contain ...`. Same behavior asserted as the plan's "alert containing ...".
- **Files modified:** `src/App.dom.test.tsx`
- **Committed in:** `9722d17` (RED commit)

**3. [Rule 1 - Bug] Re-submitting the same token after a failure did nothing**
- **Found during:** Task 2 (GREEN, reviewing the error path)
- **Issue:** after an error the user cannot retry from the paste box, since `setToken` with an unchanged token leaves the query key (and query) untouched.
- **Fix:** `App` calls `query.refetch()` when the submitted token equals the current one (user-initiated, not an automatic retry, so D-08 is respected).
- **Files modified:** `src/App.tsx`
- **Committed in:** `43d2ed2` (GREEN commit)

---

**Total deviations:** 3 auto-fixed (2 blocking, 1 bug)
**Impact on plan:** test-harness and one small UX correctness fix; no scope creep.

## Issues Encountered
None beyond the deviations. The orchestrator-owned `.planning/config.json` change and untracked `.planning/state.json` were left out of every commit.

## Authentication Gates
None. No real credentials exist yet; all credentials in tests are fabricated (`APPID-FAKE-111`, `DEVICE-FAKE-222`, `SESSION-FAKE-333`).

## Threat Flags
None beyond the plan's threat model. Mitigations present: allowlist before upstream (T-01-01, test (b)), two constant upstream calls and no join endpoint (T-01-02, negative grep), single `token` param plus regex plus URLSearchParams (T-01-03), slim projection with output guard and code-only error bodies and logs (T-01-04), no `VITE_` or credential reads in `src/` (T-01-06), React text nodes only (T-01-08). A sanity check confirmed the projection of the fixture contains neither the alias pointer email nor the attachment data.

## Known Stubs
None.

## User Setup Required
None - no external service configuration required in this plan. Deployment and credentials come in plans 01-04 and 01-05.

## Next Phase Readiness
- Plan 01-03 can add the local dev fixture API and the gate/projection test matrix against `createProxy` and `tests/fixtures/synthetic-registry.json`.
- Plan 01-04 extends `server/handler.ts` (session reuse, full upstream status table, 30 s cache) without changing the `ProxyDeps` shape.
- Open assumptions carried forward: link shapes beyond `tricount.com` and `www.tricount.com` (A7) and the 6-64 character token length are to be confirmed against the real link in plan 01-05; allowlist matching is exact and case-sensitive.

## Self-Check: PASSED

- Created files exist on disk (13 created, `src/App.tsx` modified).
- Commits `cdc0e52`, `9722d17`, `43d2ed2` are ancestors of HEAD; measured count from the plan ledger is 3.
- Task acceptance criteria and plan-level verification: `npm run typecheck`, `npm run lint`, `npx vitest run --project dom src/App.dom.test.tsx` (3/3), `npm run build` and the Node one-liner all exit 0; negative greps for `Access-Control-Allow`, `registry-synchronization` and `VITE_` pass; `git ls-files` lists nothing under `.private/` and no `.env*`.

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-29*
