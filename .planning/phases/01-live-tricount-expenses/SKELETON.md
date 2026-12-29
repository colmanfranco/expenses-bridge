# Walking Skeleton — Expenses Bridge

**Phase:** 1
**Generated:** 2026-12-29

## Capability Proven End-to-End

A user opens the deployed Vercel app on their phone, pastes the Tricount sharing link (or bare token), and sees the tricount's title and its expenses loaded live through a read-only, allowlisted proxy, with a total that matches the Tricount app to the cent.

Proven first locally by the plan 01-02 tracer on the plan 01-01 scaffold (paste → `/api/tricount` → stubbed upstream → snapshot → title and entry count), run locally through `npm run dev` with the plan 01-03 fixture API, then against the real tricount on the deployed app by the plan 01-05 tracer (`npm run smoke`).

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Framework | Vite 8 + React 19 SPA (TypeScript 7 for typecheck only), Tailwind 4, no router (tab state) | All rendering is client-side from one fetch plus localStorage; SSR or a router adds nothing for two tabs |
| Server | One Vercel Node.js function `api/tricount.ts` (Web `fetch` handler) delegating to `server/` modules; region cdg1 (D-20, near the user and Tricount) | The only server need is CORS and User-Agent: Tricount sends no CORS headers and checks the client User-Agent |
| Proxy contract | Single `GET /api/tricount?token=…`; order: method 405 → one token 400 → pattern 400 → allowlist (`TRICOUNT_ALLOWED_TOKENS`, a Vercel Secret per D-19) 403 before any upstream call → credentials 500 → login → registry; returns a slim, Zod-validated snapshot (schema 1, `shared/snapshot.ts`); `Cache-Control: private, no-store`; no CORS headers; logs `{code, upstreamStatus}` only; 30 s per-token snapshot cache with in-flight de-duplication in the function and a 30 s cooldown on the Actualizar button (D-21) | Read-only by construction (no path or method forwarding, no join call); slim DTO stays under the 4.5 MB body cap and insulates the UI from upstream drift |
| Data layer | No database. Tricount is the source of truth, read live; browser localStorage holds `eb:app` (Zustand persist v1: active token) and `eb:snap:<token>` (last snapshot for stale-while-error display) | Project constraint: frontend-only plus one thin proxy, no persistence service |
| Auth | No user accounts. Server-side Tricount installation (app UUID + device token in Vercel Secret env vars) logs in for a session token held in function memory (single-flight, refresh under 24 h left, re-login once on 401/403). The allowlist is the access gate | Credentials never reach the browser; the share token is the only user input |
| Credentials provisioning | One-time local `npm run register` run by the user (never by Claude), writing a mode-600 git-ignored file under `.private/`; separate dev installation for local live mode | Installation UUIDs register only once (one-way); credentials never pass through the chat |
| Money and dates | Integer cents parsed from upstream decimal strings; month buckets from the first 7 characters of the raw date string; es-ES `Intl` formatting with `useGrouping: 'always'` | Cent-exact totals and time-zone-independent bucketing |
| Upstream drift handling | `TRICOUNT_USER_AGENT` env var (Config type) overrides the default; 422 maps to `UPSTREAM_CLIENT_OUTDATED` with a Spanish message | A stale client version is fixed by an env change and redeploy, no code change |
| Deployment target | Vercel GitHub integration, Production on `main`, Node 24.x | Decided by the user; static SPA and function in one project |
| Directory layout | `api/` (function entry), `server/` (handler, session, upstream, projection, config), `shared/` (schema and token rules used by both sides), `scripts/` (register, capture, smoke, check-bundle), `src/domain` (pure logic), `src/data` (fetching), `src/storage` + `src/state` (localStorage), `src/features/<feature>` (UI), `src/i18n/es.ts` (all Spanish copy), `src/hooks`, `tests/` (node project) and `*.dom.test.tsx` beside components (jsdom project); real data only in git-ignored `.private/` | Pure domain code stays testable without React; later phases add features under `src/features/*` and logic under `src/domain` |
| Tooling | Vitest 5 projects (node + dom), Testing Library, Biome 2 (lint + format), `.npmrc` pinned to the public npm registry, exact versions | One test runner, one linter; the machine's global registry is private |

## Stack Touched in Phase 1

- [ ] Project scaffold (Vite, TypeScript, Tailwind, Vitest projects, Biome) — plan 01-01
- [ ] Routing — the single SPA page (01-01) and the `/api/tricount` function route (01-02); local dev route served from a fixture (01-03)
- [ ] Data — a real read of the live tricount through the proxy (01-05) and a real write and read of localStorage (`eb:app`, `eb:snap:<token>`) — plan 01-06
- [ ] UI — the paste box wired to the API (01-02), refresh, stale banner and header (01-06), month-grouped sortable list with totals (01-07)
- [ ] Deployment — running on the Vercel production URL with Secret env vars, verified by `npm run smoke` — plan 01-05

## Out of Scope (Deferred to Later Slices)

- Categories of any kind: predefined, custom, name rules, per-expense exceptions, keyword suggestions, tags export/import (Phase 2)
- Search and filters by name, category, payer or period (Phase 2)
- Group-by-name view (Phase 2)
- Insights charts, averages, trends, top lists, drill-down (Phase 3)
- Per-expense "excluir de los gráficos" (Phase 3)
- Multiple tricounts, user accounts, server-side persistence, offline query persistence
- Any write to Tricount, including joining a tricount

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- Phase 2: Categorize Expenses — tag expense names with predefined or custom categories, per-expense exceptions, bulk-confirmed keyword suggestions, persisted in versioned localStorage with a JSON export/import
- Phase 3: Spending Insights — spending by category, by month and by who paid, with period and category filters, averages, trends, drill-down and per-expense exclusion
