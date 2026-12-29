---
phase: 01-live-tricount-expenses
plan: 01
subsystem: infra
tags: [vite, react, typescript, tailwind, vitest, biome, vercel, npm, git-hooks]

requires: []
provides:
  - Vite 8 + React 19 + TypeScript 7 SPA shell (Spanish page, app name heading, non-retrying QueryClient)
  - Exact-pinned dependency set installed only from registry.npmjs.org (public .npmrc pin)
  - Vitest projects node and dom loaded from vite.config.ts
  - Biome lint and format config used by npm run lint in later plans
  - D-14 repo hygiene: .gitignore plus check:staged and hooks:install pre-commit gate
  - vercel.json function region pin cdg1 (D-20)
affects: [01-02, 01-03, 01-04, 01-05, 01-06, 01-07]

actuals:
  tokens: 45000
  tasks: 2
  commits: 1
plan_head_before: 66826260384e48611659ebbeb4a0dac0fba8a8d7
plan_head_after: 2e656f3dcd9475bc05f8b720c8bf4047f3d3a3a4

tech-stack:
  added: [react 19.3.1, react-dom 19.3.1, zustand 5.1.1, "@tanstack/react-query 5.109.0", zod 4.6.7, vite 8.4.6, "@vitejs/plugin-react 6.4.0", typescript 7.1.2, tailwindcss 4.3.5, "@tailwindcss/vite 4.3.5", vitest 5.1.2, jsdom 31.3.0, "@testing-library/react 16.3.3", "@testing-library/user-event 14.6.15", "@testing-library/jest-dom 8.0.0", "@biomejs/biome 2.6.12", "@types/node 24.19.5", "@types/react 19.3.4", "@types/react-dom 19.3.0"]
  patterns:
    - "Relative imports carry explicit .ts/.tsx extensions; server, shared and script code uses erasable TypeScript syntax only"
    - "Two Vitest projects: node (tests/**/*.test.ts) and dom (src/**/*.dom.test.tsx with jest-dom setup)"
    - "Dependency-free pre-commit gate: git hook runs npm run check:staged, fails closed"

key-files:
  created:
    - .gitignore
    - .npmrc
    - package.json
    - package-lock.json
    - tsconfig.json
    - tsconfig.app.json
    - vite.config.ts
    - vercel.json
    - biome.json
    - index.html
    - src/main.tsx
    - src/index.css
    - src/App.tsx
    - src/test-setup.ts
  modified: []

key-decisions:
  - "Biome ignores **/*.md: Biome 2.6 formats Markdown and would rewrite README.md tables, which is out of scope for the scaffold"
  - "check:staged and hooks:install are inline POSIX sh in package.json scripts, with no new package and no tracked hook file (D-14)"
  - "@types/node resolved to 24.19.5 (newest 24.x), saved exact"

patterns-established:
  - "Sensitive-path gate: .gitignore first, then pre-commit check:staged refusing .private/, .env*, tricount-creds*, registry.raw/snapshot/capture-summary/candidates .json"
  - "Fresh clone needs npm run hooks:install once; the hook lives in git's hooks dir, untracked"

requirements-completed: []

coverage:
  - id: D1
    description: "Vite 8 + React 19 + TypeScript 7 + Tailwind 4 toolchain installs from approved exact versions and passes typecheck, lint, build and the Vitest config load"
    verification:
      - kind: other
        ref: "npm run typecheck && npm run lint && npm run build && npx vitest run --passWithNoTests (all exit 0)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Public npm registry pinned via .npmrc; all 183 resolved URLs in package-lock.json are on registry.npmjs.org"
    verification:
      - kind: other
        ref: "grep -cE '\"resolved\": \"https://' package-lock.json equals the registry.npmjs.org count (183 = 183)"
        status: pass
    human_judgment: false
  - id: D3
    description: ".private/ and .env* are git-ignored, and a pre-commit hook runs check:staged, refusing any staged sensitive path with the D-14 message (force-added files included)"
    verification:
      - kind: other
        ref: "plan <verify> D-14 probe: force-added .env.example and .private/d14-probe.json commit refused, both paths listed, HEAD unchanged"
        status: pass
      - kind: other
        ref: "git check-ignore -q .private/probe && git check-ignore -q .env.local"
        status: pass
    human_judgment: false
  - id: D4
    description: "vercel.json pins the function region to cdg1 (D-20)"
    verification:
      - kind: other
        ref: "grep -c '\"cdg1\"' vercel.json"
        status: pass
    human_judgment: false
  - id: D5
    description: "Spanish SPA shell (html lang es) rendering the Expenses Bridge heading, with one QueryClient that never retries automatically (D-08)"
    verification:
      - kind: other
        ref: "grep -q 'lang=\"es\"' dist/index.html after npm run build; grep -c 'retry: false' src/main.tsx"
        status: pass
    human_judgment: false

duration: 12min
completed: 2026-12-29
status: complete
---

# Phase 1 Plan 01: Toolchain Scaffold Summary

**Vite 8 + React 19 + TypeScript 7 SPA scaffold with exact-pinned public-registry dependencies, two Vitest projects, Biome, cdg1 function region, and a git pre-commit gate (D-14) that refuses staged `.private/`, `.env*`, credentials and real-data files**

## Performance

- **Duration:** about 12 min for the resumed segment (Task 1 checkpoint round-trip not counted)
- **Started:** 2026-12-29T15:33:00Z (resume after the Task 1 approval)
- **Completed:** 2026-12-29T15:45:19Z
- **Tasks:** 2 (Task 1 checkpoint approved, Task 2 auto executed)
- **Files modified:** 14 created

## Accomplishments
- Toolchain installed from approved packages saved with exact versions; `npm run typecheck`, `lint`, `build` and `npx vitest run --passWithNoTests` all exit 0.
- Repo hygiene in place before any sensitive file exists: `.gitignore` (`.private/`, `.env`, `.env.*`, `*.local`, `dist/`, `.vercel/`, ...) and `.npmrc` pinning the public registry; all 183 lockfile `resolved` URLs are on `registry.npmjs.org`.
- D-14 pre-commit gate installed and proven: this plan's own task commit ran it, and the verify probe confirmed a force-added `.env.example` plus `.private/d14-probe.json` are refused with `D-14` and both paths listed, HEAD unchanged.
- `vercel.json` pins the function region to `cdg1` (D-20); the SPA shell is one Spanish page with the `Expenses Bridge` heading and a `QueryClient` with `retry: false` (D-08).

## Task Commits

1. **Task 1: Package legitimacy gate before the first npm install** - no commit (checkpoint only). Approved by the user ("approved"); no package was dropped. The orchestrator checked on registry.npmjs.org that every flagged package (vite 8.4.6, @vitejs/plugin-react 6.4.0, typescript 7.1.2, zustand 5.1.1, @tanstack/react-query 5.109.0, jsdom 31.3.0, @testing-library/user-event 14.6.15, @biomejs/biome 2.6.12, @types/react 19.3.4, @types/node 24.x) exists at its exact version, points to the expected source repo and has very high weekly downloads. `@types/node` resolved to 24.19.5.
2. **Task 2: Scaffold the toolchain, repo hygiene with the D-14 pre-commit gate, and the SPA shell** - `2e656f3` (feat)

**Plan metadata:** committed separately (docs: complete plan)

## Files Created/Modified
- `.gitignore`, `.npmrc` - sensitive-path ignore list and public registry pin
- `package.json`, `package-lock.json` - scripts (`dev`, `build`, `preview`, `typecheck`, `test`, `lint`, `format`, `check:staged`, `hooks:install`) and exact dependencies
- `tsconfig.json`, `tsconfig.app.json` - node-side and browser-side TypeScript 7 settings (no baseUrl, no references, no `types` entry on the node side)
- `vite.config.ts` - React and Tailwind plugins; Vitest projects `node` and `dom`
- `vercel.json` - `"regions": ["cdg1"]`
- `biome.json` - 2-space indent, width 100, single quotes, recommended rules
- `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`, `src/test-setup.ts` - SPA shell
- Not in git: `.git/hooks/pre-commit` written by `npm run hooks:install`

## Decisions Made
- Biome excludes `**/*.md`; see the deviation below.
- `check:staged` reads staged paths with `git diff --cached --name-only --diff-filter=d`, fails closed if git fails, and uses an `if ... then ... fi` block so a refusal cannot be turned back into exit 0.
- No `allow-scripts` config was added for esbuild/fsevents; npm printed no warning in this install.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Biome rewrote README.md during `npm run format`**
- **Found during:** Task 2 (step 7, first `npm run format`)
- **Issue:** Biome 2.6 formats Markdown; `biome check --write .` reformatted the table in the tracked `README.md`, and without an exclusion `npm run lint` would flag it after revert.
- **Fix:** Reverted `README.md` with `git checkout -- README.md` and added `!**/*.md` to `files.includes` in `biome.json`.
- **Files modified:** `biome.json`
- **Verification:** `npm run lint` exits 0 and `git status` shows `README.md` unchanged.
- **Committed in:** `2e656f3` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** The plan's exclude list gained one entry (Markdown). No scope creep.

## Issues Encountered
None beyond the deviation above. The orchestrator-owned working-tree changes to `.planning/STATE.md`, `.planning/config.json` and `.planning/state.json` were left out of the task commit as instructed.

## Authentication Gates
None.

## User Setup Required
None - no external service configuration required. A fresh clone needs `npm run hooks:install` once to enable the D-14 pre-commit hook.

## Threat Flags
None - no new network endpoints, auth paths or trust-boundary schema beyond the plan's threat model (T-01-05, T-01-07, T-01-31, T-01-SC are mitigated as planned).

## Known Stubs
None. `src/App.tsx` is an intentional shell; plan 01-02 renders the paste box and data view inside it.

## Next Phase Readiness
- Plan 01-02 (tracer: paste box, `/api/tricount`, snapshot) can start on a green build; it should add `api/`, `server/`, `shared/`, `tests/` folders, which tsconfig.json already includes.
- Import convention for every later plan: explicit `.ts`/`.tsx` extensions on relative imports; erasable TypeScript syntax only in server, shared and script code.

## Self-Check: PASSED

- Created files exist: .gitignore, .npmrc, package.json, package-lock.json, tsconfig.json, tsconfig.app.json, vite.config.ts, vercel.json, biome.json, index.html, src/main.tsx, src/index.css, src/App.tsx, src/test-setup.ts
- Task commit `2e656f3` is an ancestor of HEAD
- All Task 2 acceptance criteria and the `<verify>` D-14 probe pass; plan-level verification commands exit 0

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-29*
