---
phase: 01-live-tricount-expenses
plan: 05
subsystem: infra
tags: [vercel, deployment, spike, tricount, smoke, readme, runbook]

requires:
  - phase: 01-live-tricount-expenses
    provides: "Plan 01-04: register, capture, smoke and check-bundle scripts, hardened proxy"
provides:
  - "Live production deployment at https://expenses-bridge.vercel.app serving the allowlisted tricount through the read-only proxy with env credentials only"
  - "01-SPIKE.md: spike checklist items 1-10 answered with aggregates only, normalizer implications, deployed latencies"
  - "README setup, registration, environment variable, local development, 422 runbook, adding a tricount and checks sections"
affects: [01-07]

actuals:
  tokens: 28000
  basis: touched
  tasks: 2
  commits: 1
plan_head_before: 363c445f9321e7ae9b3d5d3187da2ae76ed254e2
plan_head_after: 693d89b3e1c566d0787e38c2b894b6fdeedb67f0

tech-stack:
  added: []
  patterns:
    - "Spike facts recorded as aggregates only in a public repo; real totals and near-midnight rows stay under .private/"

key-files:
  created:
    - .planning/phases/01-live-tricount-expenses/01-SPIKE.md
  modified:
    - README.md

key-decisions:
  - "The real tricount is not truncated: all three Pagination links are null, 958 is not a round number, earliest date 2024-09-22, projected snapshot 239 224 bytes (5.3 percent of the 4.5 MB cap), so no pagination support is needed and plan 01-07 can normalize the single registry read"
  - "TOKEN_PATTERN, the token parser and its tests stay unchanged: the real token (18 characters, leading t) already matches; the real link shape is proven by the user's phone paste check"
  - "Only NORMAL/ACTIVE rows (958, all negative, all EUR) exist today, so INCOME, BALANCE, SETTLED and INACTIVE handling in the normalizer rests on research and synthetic fixtures, not on live observation"

requirements-completed: [DATA-02, DATA-04, DATA-07]

coverage:
  - id: D1
    description: "01-SPIKE.md records spike checklist items 1-10 (counts, enums, dates, sizes, latencies) with no token, name, description, uuid or amount, and states the truncation verdict"
    verification:
      - kind: other
        ref: "node scripts/check-bundle.ts --secrets-only README.md .planning/phases/01-live-tricount-expenses/01-SPIKE.md prints clean (2 files, 5 needles)"
        status: pass
    human_judgment: true
    rationale: "A scanner proves no credential or token value leaks; whether the narrative aggregates contain nothing identifying, and the figures match capture-summary.json, is a judgment the scan does not assert"
  - id: D2
    description: "The production deployment passes the lock-down matrix (POST 405, malformed 400, extra parameter 400, non-allowlisted 403, allowlisted 200 twice with a schema-valid 958-entry snapshot)"
    requirement: DATA-04
    verification:
      - kind: e2e
        ref: "npm run smoke against https://expenses-bridge.vercel.app, 6 of 6 PASS"
        status: pass
    human_judgment: false
  - id: D3
    description: "README documents setup, one-time registration, environment variables (Secret types, redeploy rule, no VITE_ prefix), local development, the 422 runbook (edit TRICOUNT_USER_AGENT in Vercel and redeploy, no code change), adding a tricount and checks"
    requirement: DATA-07
    verification:
      - kind: other
        ref: "grep -c TRICOUNT_USER_AGENT / 'npm run register' / redeploy on README.md all >= 1, and --secrets-only scan clean"
        status: pass
    human_judgment: true
    rationale: "The 422 runbook is only proven by the UA drill in Vercel (bogus value, redeploy, smoke expects UPSTREAM_CLIENT_OUTDATED, then remove), which only the account owner can run"
  - id: D4
    description: "The user pastes the real sharing link on the deployed app and sees the real tricount title and entries, and reopening the app shows it again"
    requirement: DATA-02
    verification: []
    human_judgment: true
    rationale: "Only the user holds the real link and can judge real data on a real device; the deployed proxy path is proven by smoke, the UI paste path is not"
  - id: D5
    description: "No credential, session token or share token appears in the browser's Network response or Local Storage of the deployed app"
    verification: []
    human_judgment: true
    rationale: "The real credential values must not be shown to Claude, so only the user can compare them against DevTools"
  - id: D6
    description: "Token pattern and link parser accept the real token without change"
    verification:
      - kind: unit
        ref: "tests/domain/token.test.ts (npx vitest run --project node tests/domain/token.test.ts, 16 passed); capture-summary tokenMatchesPattern true"
        status: pass
    human_judgment: false

duration: 25min
completed: 2026-12-30
status: complete
---

# Phase 1 Plan 05: Live deployment, spike and runbook Summary

**Production deployment at expenses-bridge.vercel.app serves the real 958-entry tricount through the allowlisted proxy using only Vercel Secret env credentials (smoke 6 of 6 PASS), with the spike recorded as aggregates in 01-SPIKE.md (no truncation, 239 KB projection) and the 422 runbook in the README.**

## Performance

- **Duration:** 25 min (this continuation; Task 1 was a human-action checkpoint)
- **Started:** 2026-12-30T10:30:00Z
- **Completed:** 2026-12-30T10:55:00Z
- **Tasks:** 2 (Task 1 human action, Task 2 tracer)
- **Files modified:** 2 (1 created, 1 modified)

## Accomplishments

- The deployed function reaches Tricount from Vercel and returns the real tricount (958 entries, 239 224 bytes) for the allowlisted token; the lock-down matrix passes with 405, 400, 400, 403 and 200 twice. The first allowlisted request took 3 971 ms (login plus registry read), the second 136 ms from the 30 s per-token cache.
- The truncation guard passed on every signal: all three `Pagination` links are null, 958 is not a round number, the earliest date is 2024-09-22, and the projected snapshot is 5.3 percent of the 4.5 MB cap. No pagination plan is needed.
- `01-SPIKE.md` answers checklist items 1-10 and the normalizer implications: only NORMAL/ACTIVE rows exist, all amounts negative, EUR throughout with `amount_local` on every entry, ISO-style dates on every entry, nested owner shape only, `uuid` on every entry, 2 members with real display names, 956 of 958 entries UNCATEGORIZED.
- The README now carries Setup, Registration (one time), Environment variables, Local development, Fixing a 422, Adding a tricount and Checks sections, and the roadmap/status lines read "In progress".
- `npm run check:bundle` passes with both credential files present (`clean (3 files, 9 needles)`), and the secrets-only scan of README and SPIKE is clean; no `.private/` file is tracked.

## Task Commits

1. **Task 1: User registers the installations, connects Vercel, sets env vars and runs the capture** - human action, no commit (credentials and captures live under git-ignored `.private/`)
2. **Task 2: Tracer, deployed app serves the real tricount; spike and runbook recorded** - `693d89b` (docs)

**Plan metadata:** recorded in the docs commit that follows this SUMMARY.

## Files Created/Modified

- `.planning/phases/01-live-tricount-expenses/01-SPIKE.md` - spike answers, normalizer implications, deployed checks (aggregates only)
- `README.md` - setup, registration, env var table, local development, 422 runbook, checks; status updated

## Decisions Made

- No truncation: proceed with the single registry read; pagination support is not needed for this tricount.
- Token pattern, parser and token tests unchanged (real token matches; link shape verified by the user's paste).
- The normalizer's treatment of INCOME, BALANCE, SETTLED and INACTIVE stays research- and fixture-based, because the live tricount contains none of them.

## Deviations from Plan

None - plan executed exactly as written.

Notes that are not deviations:

- The user did not report an expense count or earliest date from the Tricount app, so the "user-reported count differs" truncation signal had no input and is recorded as not provided; the other signals cleared the guard.
- Smoke's first request is the first of the run, not a guaranteed cold start after a fresh deployment, and the SPIKE says so.
- The Vercel build warnings `Unknown env config "cache-dir"` come from Vercel's build image, not this repo, and need no change.

## Issues Encountered

None.

## Authentication Gates

Task 1 was the plan's designed human-action gate (registration, Vercel connection, Secret env vars, capture). It completed with "done" and the production URL; the executor verified file existence and variable names only, never values.

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path or trust-boundary file access.

## User Setup Required

External services were configured by the user in Task 1 (Vercel project, Secret env vars `TRICOUNT_APP_ID`, `TRICOUNT_DEVICE_TOKEN`, `TRICOUNT_ALLOWED_TOKENS`; `TRICOUNT_USER_AGENT` left unset). Remaining owner checks from this plan (human_judgment items D3 to D5):

1. On a phone, open https://expenses-bridge.vercel.app, paste the real sharing link and press Cargar; the real title and entries appear, and reopening the app shows them without asking again.
2. UA drill: set `TRICOUNT_USER_AGENT` to `com.bunq.tricount.android:RELEASE:1.0.0:1:ANDROID:13:C`, redeploy, run `npm run smoke -- --expect UPSTREAM_CLIENT_OUTDATED`, open the app and press Actualizar (the Spanish version-rejected banner shows with the last data kept); then delete the variable, redeploy and run `npm run smoke`.
3. DevTools: in the deployed app, check Network (the `/api/tricount` response) and Application, Local Storage: neither holds the app UUID, device token or a session token.

## Next Phase Readiness

- Plan 01-07 (normalizer and reconciliation) can start: counts, enum values, date format and owner shapes are settled; the candidate totals and two near-midnight rows are in `.private/capture-summary.json` for the reconciliation against the Tricount app.
- Open for 01-07: UTC versus local date handling (compare the two near-midnight rows), and live behaviour of INCOME, BALANCE, SETTLED and INACTIVE rows, none of which exist in this tricount yet.

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-30*

## Self-Check: PASSED

- Files exist: `01-SPIKE.md`, `README.md`
- Commit 693d89b is an ancestor of HEAD
- Acceptance criteria: `## Spike answers` 1, `## Deployed checks` 1, `TRICOUNT_USER_AGENT` in README 2, `npm run register` 2, `redeploy` 2, `npm run smoke` all PASS (6 of 6), `--secrets-only` scan prints `clean (2 files, 5 needles)`, `git ls-files -- .private` empty
- Plan verification: `npm run check:bundle` `clean (3 files, 9 needles)`, `npx vitest run --project node tests/domain/token.test.ts` 16 passed, `npm run lint` clean
