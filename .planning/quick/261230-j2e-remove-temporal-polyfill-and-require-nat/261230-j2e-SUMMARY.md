---
quick_id: 261230-j2e
type: quick
subsystem: runtime-boot
tags: [temporal, polyfill-removal, supply-chain]
provides:
  - native-Temporal-only boot with a fixed Spanish unsupported-browser screen
affects: [src/main.tsx, ErrorScreen, es.ts]
actuals:
  tasks: 2
  commits: 2
plan_head_before: b97e738
plan_head_after: b1022df5c6518f8036a39343578847d5cf656ff9
tech-stack:
  added: []
  removed: [temporal-polyfill, temporal-spec, temporal-utils]
key-files:
  modified:
    - src/main.tsx
    - src/main.dom.test.tsx
    - src/features/setup/ErrorScreen.tsx
    - src/i18n/es.ts
    - package.json
    - package-lock.json
    - .claude/CLAUDE.md
    - .planning/research/STACK.md
    - .planning/phases/01-live-tricount-expenses/01-CONTEXT.md
key-decisions:
  - "D-23: native Temporal required (Chrome 144+, Firefox 139+, Safari/iOS 27.3+); no polyfill; supersedes D-22"
completed: 2026-12-30
status: complete
---

# Quick Task 261230-j2e: Remove temporal-polyfill, require native Temporal Summary

**The app now boots only on browsers with native Temporal; others get a fixed Spanish "update your browser" screen with no button, and `temporal-polyfill` plus its two transitive packages are gone.**

## Commits

- `2885146` feat(quick-261230-j2e): drop temporal-polyfill, require native Temporal
- `b1022df` docs(quick-261230-j2e): record D-23, native Temporal required, no polyfill

## What changed

- `src/main.tsx`: dynamic polyfill import and try/catch deleted; `temporalReady` is a plain `typeof globalThis.Temporal` check; renders `<ErrorScreen message={es.unsupportedBrowser} />` when false.
- `src/features/setup/ErrorScreen.tsx`: `actionLabel`/`onAction` optional, button renders only when both given. `AppErrorBoundary` unchanged.
- `src/i18n/es.ts`: added `unsupportedBrowser`; removed `startupFailed` and `reload` (only main.tsx used them).
- `src/main.dom.test.tsx`: polyfill-failure test replaced by the unsupported-browser test (alert text equals `es.unsupportedBrowser`, no button, no paste box); `doUnmock('temporal-polyfill/global')` removed. RED confirmed before GREEN.
- Docs: D-23 added to `01-CONTEXT.md` and D-22 marked superseded; the polyfill sentence replaced in `.claude/CLAUDE.md` and `.planning/research/STACK.md`.

## Verification

- dom project `src/main.dom.test.tsx`: 3/3 pass. Full suite: 17 files, 241/241 tests pass.
- `npm run typecheck`, `npm run lint`: clean. `npm run build`: ok, single JS chunk; `ls dist/assets | grep -c global.esm` = 0. `npm run check:bundle`: clean (3 files, 9 needles).
- `grep temporal-polyfill` over src, package.json, package-lock.json, CLAUDE.md, STACK.md: no output. `grep -c '"node_modules/temporal-' package-lock.json` = 0.
- Pre-commit hook ran on both commits (no `--no-verify`).

## Lockfile diff

Only `temporal-polyfill`, `temporal-spec`, `temporal-utils` node_modules entries and the root `temporal-polyfill` dependency line were removed. Nothing added or upgraded.

## Deviations from Plan

None. One formatting fix (Biome wrapped the long `unsupportedBrowser` string) before the first commit.

## Self-Check: PASSED

Commits `2885146` and `b1022df` exist on `main`; all modified files present; T-01-SC (plan 01-07 supply-chain threat) is closed because the dependency no longer exists.
