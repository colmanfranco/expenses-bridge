# Phase 1: Live Tricount Expenses - Research

**Researched:** 2026-12-29
**Domain:** Vite + React SPA with one read-only Vercel Node function proxying the unofficial Tricount (bunq) API; integer-cent money; localStorage snapshot cache
**Confidence:** MEDIUM-HIGH (toolchain and Vercel packaging verified by local probe and official docs; real Tricount payload shape still unmeasured, which is exactly what the Phase 1 spike must settle)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**First visit and remembering the tricount**
- **D-01:** First visit (no remembered tricount) shows a single centered paste box: app name, one line of explanation, a field "Pega el enlace de tu Tricount" and a "Cargar" button. Nothing else.
- **D-02:** After a successful load, the header shows the tricount title, both members' display names, total spent and entry count.
- **D-03:** A small "Cambiar" link in the header returns to the paste box. Switching keeps any saved data/tags stored under the previous token (storage stays keyed by token).
- **D-04:** A malformed link or a token not on the allowlist gets an explicit Spanish message saying the tricount is not authorized and to add it to `TRICOUNT_ALLOWED_TOKENS` in Vercel and redeploy (user prefers helpful over hiding the allowlist).

**Loading, refresh and errors**
- **D-05:** Opening the app with a remembered tricount shows the last saved expenses instantly, fetches fresh data in the background, and updates quietly when it arrives (stale-while-revalidate). The snapshot cache is disposable and separate from user tag data.
- **D-06:** Header holds a small "↻ Actualizar" button next to "Actualizado hace X".
- **D-07:** When a fetch fails and saved data exists, a yellow banner appears above the list stating the reason and the age of the data shown ("No se pudo actualizar: … Mostrando datos de hace 2 h."); the list stays usable. With no saved data, the same message appears in place of the list.
- **D-08:** Error messages are plain Spanish plus a concrete fix hint, e.g. 422 → "Tricount ha rechazado la versión de la app. Hay que actualizar TRICOUNT_USER_AGENT en Vercel y volver a desplegar."; 429 → wait-and-retry-later wording; never auto-retry a 429.

**Expense list**
- **D-09:** Phone-first layout: compact rows that work on a phone and scale up on a laptop.
- **D-10:** Expenses grouped under month headers showing the month and that month's spending total (e.g. "diciembre 2026 · 1.234,50 €"), newest first, all ~900 entries loaded (no pagination). Sorting by amount drops the month headers into one flat list (EXP-03: sort by date or amount).
- **D-11:** Income and settle-up (BALANCE) entries are shown in the list but greyed out with an "Ingreso" / "Liquidación" badge, so the list still matches Tricount; they never count toward totals.
- **D-12:** Each row: name (bold) with amount right-aligned; date and "pagó X" small underneath. Leave room for a category pill to be added in Phase 2.

**Setup, deploy and local data**
- **D-13:** The executor writes the one-time registration script (e.g. `npm run register`); the user runs it themselves (`! npm run register`). It writes credentials to a git-ignored file and never prints them into the chat; the user adds them to Vercel env vars. Credentials never pass through the Claude session. The plan must include a `checkpoint:human-action` for this step. — **Reversibility:** one-way — since 2026-12-19 an installation UUID can be registered only once; losing the device token means re-registering a new installation.
- **D-14:** The repo is public (github.com/colmanfranco/expenses-bridge). Credentials files, `.env*`, and the real-data fixture must be git-ignored before they are created; verify nothing sensitive is staged before each commit.
- **D-15:** Deploy via Vercel's GitHub integration: pushes to `main` deploy to production, PRs get preview URLs. The user connects the repo in Vercel (human action).
- **D-16:** Use the default `*.vercel.app` URL (e.g. expenses-bridge.vercel.app); no custom domain.
- **D-17:** The spike saves a redacted copy of the real tricount response as a git-ignored fixture. Local development reads that fixture by default; an env switch enables live proxy calls with separate dev credentials (dev and prod never share a device token).

### Claude's Discretion
- Visual style (colors, typography, dark mode details) within a clean, phone-first look; may borrow from the "Pagos y gastos" artifact's palette.
- Exact Spanish copy beyond the strings fixed above.
- Loading skeleton/spinner style for the first load with no cache.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope. (Phase boundary: not in this phase are categories, the category column/pill and category filters (Phase 2), search/filters (EXP-02, Phase 2), insights/charts and per-expense exclusion (Phase 3).)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DATA-01 | Paste link or bare token; extract, validate, remember | Token parser pattern (host + last path segment, case preserved); Zustand `persist` for `activeToken` |
| DATA-02 | Live load via read-only `GET /api/tricount?token=` | Proxy design; verified `api/` + Vite coexistence in local `vercel build` |
| DATA-03 | Server-side allowlist; others rejected | Check order: method, params, regex, allowlist (before any upstream call), fail closed when env empty |
| DATA-04 | Server-side creds, session reuse, re-login once | Module-memory single-flight session; re-login facts live-verified in CLAUDE.md "Tricount Auth" table |
| DATA-05 | Slim validated projection | `shared/snapshot.ts` Zod contract; tolerant extraction in `server/project.ts`; dropped-entry counter |
| DATA-06 | 422/429/down → Spanish error, keep last data | Error-code contract + TanStack Query keeps `data` on refetch error |
| DATA-07 | UA via env var | `TRICOUNT_USER_AGENT`, code default; env edits need a redeploy |
| DATA-08 | Manual refresh + "last updated" | `fetchedAt` from proxy; `refetch()`; client cooldown |
| DATA-09 | Only NORMAL counts; BALANCE never; INCOME excluded with count | `domain/normalize` kind/status policy constants, finalized by spike |
| DATA-10 | Totals match Tricount to the cent; string dates | Decimal-string → integer cents; `slice(0,7)`; reconciliation checkpoint |
| EXP-03 | Sort by date or amount | Pure `sortExpenses` / `groupByMonth` in domain |
</phase_requirements>

## Summary

The stack in `.claude/CLAUDE.md` is sound and I re-verified its versions against the public npm registry today (vite 8.4.6, react 19.3.1, typescript 7.1.2, vitest 5.1.2, zod 4.6.7, zustand 5.1.1, @tanstack/react-query 5.109.0). The main remaining unknowns are all properties of the real Tricount payload (pagination/truncation, status and type distribution, timezone, size). They cannot be answered by desk research. The plan must make the spike an explicit, user-run task with a reconciliation checkpoint against the Tricount app, and keep the normalizer's status/kind policy in one constants block that the spike finalizes.

I ran a throwaway probe in the scratchpad (not in the repo) using the real `vercel build` CLI (69.10.0), TypeScript 7.1.2, Vitest 5.1.2 and Vite 8.4.6 to settle the riskiest integration question: how `api/` code imports `server/` and `shared/` code. Result: with `"type": "module"`, extensionless relative imports build but fail at runtime with `ERR_MODULE_NOT_FOUND`. Relative imports written with explicit `.ts` extensions, plus `allowImportingTsExtensions` and `rewriteRelativeImportExtensions`, work in tsc, native Node 24 type stripping, Vitest, Vite and the Vercel builder (which rewrites them to `.js`). TypeScript 7.1.2 has removed `baseUrl`, which the shadcn Vite instructions tell you to add. Use `paths` alone.

Two environmental traps matter for the planner. First, this machine's global npm registry is a private AWS CodeArtifact repository; a project `.npmrc` pinning the public registry is mandatory or the lockfile will embed unreachable URLs that break the Vercel build. Second, es-ES `Intl.NumberFormat` does not group four-digit numbers by default, which contradicts D-10's example "1.234,50 €"; `useGrouping: 'always'` fixes it.

**Primary recommendation:** Build the walking skeleton in this order: (1) scaffold with `.gitignore`/`.npmrc` first, (2) deploy a real thin `api/tricount.ts` (validation + allowlist + stubbed upstream) to Vercel and curl it, (3) registration script behind a `checkpoint:human-action`, (4) live proxy plus user-run spike capture and reconciliation checkpoint, (5) domain + UI against the captured fixture.

## Project Constraints (from CLAUDE.md)

From `./.claude/CLAUDE.md` (project) and `~/.claude/CLAUDE.md` (global):
- Architecture: frontend app plus one thin serverless proxy function, no database. Proxy is read-only, forwards only the calls needed to read one tricount.
- Tricount credentials (installation UUID, device token) live in server env vars, never in the browser; never `VITE_`-prefixed.
- Hosting Vercel (frontend + function in one project); persistence browser localStorage only.
- UI in Spanish, code in English. User-Agent must be an env var so a 422 is fixed without a code change.
- Stack is fixed: Vite 8, React 19, TypeScript 7 (`tsc --noEmit` only), Tailwind 4, shadcn/ui, Zustand 5 `persist`, TanStack Query 5, Zod 4, Vitest 5 + jsdom + Testing Library, Biome. Node `24.x` in `engines`. No Next.js, no Edge runtime, no router, no i18n library, no date/money library, floats never used for money.
- Do not use `registry-synchronization` (join) from the proxy; no generic rewrite/reverse proxy to the upstream host; no session or device token in the browser.
- GSD workflow enforcement: file edits go through a GSD command.
- Global guidelines: simplicity first (no speculative features), surgical changes, goal-driven execution with verifiable success criteria.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Parse pasted link/bare token | Browser | — | Pure string logic; the server re-validates the token independently |
| Token allowlist and format gate | API / Backend | — | Must reject before any upstream call; allowlist lives in server env |
| Upstream auth (device-token login, session reuse, re-login) | API / Backend | — | Credentials must never reach the browser |
| Registry fetch and projection to slim snapshot | API / Backend | — | Keeps raw payload (PII, attachments) and 4.5 MB cap out of the browser |
| Normalization (cents, kind, status, nameKey-free in P1) and totals | Browser (pure `domain/`) | — | Deterministic, testable without network; reused by Phases 2-3 |
| Sorting and month grouping | Browser (pure `domain/`) | — | Interactive, ~900 rows, no server round trip |
| Active-token and snapshot persistence | Browser localStorage | — | Project constraint; snapshot is disposable |
| Error code → Spanish message | Browser | API (stable codes) | Copy lives with the UI; server only emits stable codes |
| Static hosting and function hosting | Vercel CDN / Functions | — | Single project, Git-integration deploy |
| One-time registration | Local script (developer machine) | — | Never in the request path; one-way operation |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| vite | 8.4.6 | Build and dev server | Project decision; engines `^20.19.0 \|\| >=22.12.0` [VERIFIED: npm registry] |
| @vitejs/plugin-react | 6.4.0 | React transform | Pairs with Vite 8 [VERIFIED: npm registry] |
| react / react-dom | 19.3.1 | UI | Project decision [VERIFIED: npm registry] |
| typescript | 7.1.2 | `tsc --noEmit` typecheck; also accepted by the Vercel builder | Verified locally: Vercel builder logs "Using the TypeScript 7.1.2 compiler executable for transpilation" [VERIFIED: local probe] |
| tailwindcss + @tailwindcss/vite | 4.3.5 | Styling | Project decision [VERIFIED: npm registry] |
| zustand | 5.1.1 | `persist` for `activeToken` | Project decision [VERIFIED: npm registry] |
| @tanstack/react-query | 5.109.0 | One query: SWR, error retention, refetch | `initialData` + `initialDataUpdatedAt` give instant cached render plus background refetch [CITED: tanstack.com/query/latest/docs/framework/react/guides/initial-query-data] |
| zod | 4.6.7 | Shared snapshot contract, validates both sides | Bundled correctly into the Vercel function (probe output contained `node_modules/zod`) [VERIFIED: local probe] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| vitest | 5.1.2 | Unit and component tests | Engines `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` [VERIFIED: npm registry] |
| jsdom | 31.3.0 | DOM env for component tests | Component tests project only |
| @testing-library/react 16.3.3, user-event 14.6.15, jest-dom 8.0.0 | as listed | Component tests | Paste box, banner, sort toggle |
| @biomejs/biome | 2.6.12 | Lint + format | Project decision |
| @types/node | `^24` (latest is 26.6.12) | Node typings | Pin to 24 to match the runtime; `@types/node@24` resolves to 24.19.x [VERIFIED: npm registry] |
| @types/react 19.3.4, @types/react-dom 19.3.0 | as listed | React typings | Standard |
| shadcn CLI 4.24.1 + radix-ui, lucide-react, clsx, tailwind-merge, tw-animate-css | as in CLAUDE.md | Copy-in Button/Input/Badge/Alert | Optional in Phase 1; see Pitfall 7 about `baseUrl` |

Not needed in Phase 1 (do not install yet): `recharts`, `react-is` (Phase 3), `@vercel/functions` (see Session handling decision), Playwright, coverage tooling, a router.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Module-memory session | `getCache()` from `@vercel/functions` | Adds a dependency and a team-shared cache on Hobby for a value that re-login regenerates cheaply; revisit only if the spike shows login latency or 429 trouble |
| TanStack Query | Hand-rolled fetch hook | Locked by CLAUDE.md; SWR plus error-retains-data semantics is exactly D-05/D-07 |
| `tsx` for scripts | Native Node 24 type stripping | Verified native works with `.ts` specifiers, so no extra dependency |

**Installation (after the human-verify checkpoint):**
```bash
npm install react@19.3.1 react-dom@19.3.1 zustand@5.1.1 @tanstack/react-query@5.109.0 zod@4.6.7
npm install -D vite@8.4.6 @vitejs/plugin-react@6.4.0 typescript@7.1.2 tailwindcss@4.3.5 @tailwindcss/vite@4.3.5 \
  vitest@5.1.2 jsdom@31.3.0 @testing-library/react@16.3.3 @testing-library/user-event@14.6.15 \
  @testing-library/jest-dom@8.0.0 @biomejs/biome@2.6.12 @types/node@24 @types/react@19.3.4 @types/react-dom@19.3.0
```
`npm view` against this machine's default registry fails with an auth error (CodeArtifact). Versions above were read with `--registry https://registry.npmjs.org --userconfig /dev/null`.

## Package Legitimacy Audit

Run via `gsd_run query package-legitimacy check --ecosystem npm ...` on 2026-12-29. No package returned SLOP and none has a postinstall script (`npm view <pkg> scripts.postinstall` empty for vite, zustand, @tanstack/react-query). Every SUS verdict has the reason `too-new` (the latest release was published within the last few weeks) and/or `unknown-downloads` (the seam returned no download figure for scoped or `@types` packages). These are mainstream packages named in the project's own STACK research; the flag reflects release recency, not name squatting. Per protocol the planner inserts one `checkpoint:human-verify` before the first install covering all SUS rows, and keeps exact versions pinned via the lockfile.

| Package | Registry | Latest publish | Weekly downloads | Source Repo | Verdict | Disposition |
|---------|----------|----------------|------------------|-------------|---------|-------------|
| react, react-dom | npm | 2026-10-14 | 295M / 280M | github.com/react/react | OK | Approved |
| tailwindcss, @tailwindcss/vite | npm | 2026-11-06 | 200M / 78M | github.com/tailwindlabs/tailwindcss | OK | Approved |
| zod | npm | 2026-10-12 | 459M | github.com/colinhacks/zod | OK | Approved |
| vitest | npm | 2026-11-25 | 210M | github.com/vitest-dev/vitest | OK | Approved |
| @testing-library/react, jest-dom | npm | 2026-08-27 / 2026-11-19 | 105M / 95M | github.com/testing-library/* | OK | Approved |
| @types/react-dom, clsx | npm | 2026-09-09 / 2024-04-23 | 228M / n/a | DefinitelyTyped / lukeed/clsx | OK | Approved |
| vite | npm | 2026-12-24 | 316M | github.com/vitejs/vite | SUS (too-new) | Flagged, human-verify |
| @vitejs/plugin-react | npm | 2026-12-22 | 156M | github.com/vitejs/vite-plugin-react | SUS (too-new) | Flagged, human-verify |
| typescript | npm | 2026-12-17 | 477M | github.com/microsoft/TypeScript | SUS (too-new) | Flagged, human-verify |
| zustand | npm | 2026-12-22 | 100M | github.com/pmndrs/zustand | SUS (too-new) | Flagged, human-verify |
| @tanstack/react-query | npm | 2026-12-27 | 95M | github.com/TanStack/query | SUS (too-new) | Flagged, human-verify |
| jsdom | npm | 2026-12-13 | 167M | github.com/jsdom/jsdom | SUS (too-new) | Flagged, human-verify |
| @testing-library/user-event | npm | 2026-12-10 | 90M | github.com/testing-library/user-event | SUS (too-new) | Flagged, human-verify |
| @biomejs/biome | npm | 2026-12-22 | 33M | github.com/biomejs/biome | SUS (too-new) | Flagged, human-verify |
| @types/react, @types/node | npm | 2026-12-14 / 2026-12-10 | 270M / unknown | DefinitelyTyped | SUS (too-new; unknown downloads for @types/node) | Flagged, human-verify |
| shadcn, radix-ui, lucide-react, tailwind-merge, tw-animate-css | npm | Dec 2026 | unknown | shadcn-ui/ui, radix-ui/primitives, lucide-icons/lucide, dcastil/tailwind-merge, Wombosvideo/tw-animate-css | SUS (too-new, unknown downloads) | Flagged, human-verify (only if shadcn is adopted in Phase 1) |

**Packages removed due to SLOP:** none
**Packages flagged SUS:** all rows marked SUS above; the planner inserts one `checkpoint:human-verify` before install.

## Architecture Patterns

### System Architecture Diagram

```
                          (one-time, local, never deployed)
              npm run register ──▶ POST /v1/session-registry-installation
                       │                      (no auth header, new UUID + RSA pubkey)
                       ▼
        .private/tricount-creds[.dev].env  (mode 600, git-ignored; user copies to Vercel env)

 Browser (no secrets)                          Vercel project (same origin)                       Upstream
┌──────────────────────────────┐   GET /api/tricount?token=tXXXX   ┌──────────────────────────────┐
│ paste box ─▶ parseToken      │ ────────────────────────────────▶ │ api/tricount.ts  (thin)      │
│   │ valid                    │                                   │  1 method GET? else 405      │
│   ▼                          │                                   │  2 only ?token= ? else 400   │
│ activeToken (Zustand persist)│                                   │  3 regex ^t[A-Za-z0-9]{6,64}$│
│   │                          │                                   │  4 allowlist? else 403 ──────┼─▶ (never reaches upstream)
│   ▼                          │                                   │  5 env present? else 500     │
│ useQuery                     │                                   │  6 in-memory TTL cache hit?  │
│  initialData = snapshot cache│                                   │  7 session (memory, single-  │
│  (eb:snap:<token>)           │                                   │    flight login w/ device    │──▶ POST /v1/session-registry-installation
│  staleTime 0 ⇒ bg refetch    │                                   │    token) ; 403 ⇒ relogin 1x │◀── token + UserPerson.id
│   │                          │ ◀──────────────────────────────── │  8 GET /v1/user/{id}/registry│──▶ GET registry?public_identifier_token=
│   ▼ zod.parse(snapshot)      │   JSON snapshot v1 | {error:{code}}│  9 project() → Snapshot v1   │◀── Response[ Registry ]
│ write snapshot cache         │   Cache-Control: private,no-store │ 10 zod.parse(output) guard   │
│   ▼                          │                                   └──────────────────────────────┘
│ domain/normalize → Ledger    │
│ (cents, kind, status, totals)│
│   ▼ sort / groupByMonth      │
│ header + banner + month list │
└──────────────────────────────┘
```

### Recommended Project Structure
```
api/tricount.ts            # ~15 lines: wires env + fetch into server/handler
server/                    # NOT under api/ (Vercel makes one function per api/ file)
  handler.ts               # handleRequest(request, deps): validation order, error mapping
  config.ts                # parse env once (APP_ID, DEVICE_TOKEN, USER_AGENT, ALLOWED_TOKENS)
  session.ts               # createSession(deps): single-flight login, retry-once support
  upstream.ts              # fetchRegistry(token): login/GET with AbortSignal.timeout
  project.ts               # raw registry -> Snapshot v1 (tolerant, counts dropped entries)
shared/snapshot.ts         # Zod schema + type, imported by server and browser
scripts/
  register.ts              # dependency-free; node built-ins only
  capture.ts               # user-run spike; imports ../server/*.ts natively; prints aggregates only
src/
  domain/                  # PURE: token, money, normalize, sort, group, format
  storage/                 # StoragePort, snapshotCache
  data/fetchSnapshot.ts    # fetch + zod parse + typed ApiError
  state/ , features/{setup,expenses}/ , ui/
tests/ (node project)  src/**/*.dom.test.tsx (dom project)  tests/fixtures/synthetic-*.json (committed)
.private/                  # git-ignored: creds, real raw + snapshot fixtures
```
Config files: root `tsconfig.json` is the node-side config (api, server, shared, scripts, vite.config.ts, tests) and `tsconfig.app.json` covers `src/` (DOM, JSX). Do not use project references: Vercel documents that its TypeScript support excludes "Path Mappings" and "Project References" [CITED: vercel.com/docs/functions/runtimes/node-js].

### Pattern 1: Import convention that works on Vercel, Node, Vite, Vitest and tsc
**What:** Write relative imports in `api/`, `server/`, `shared/` and `scripts/` with `.ts` extensions; enable the two TS options. [VERIFIED: local probe with vercel CLI 69.10.0, TypeScript 7.1.2, Vitest 5.1.2, Vite 8.4.6, Node 24.19.0]
```jsonc
// root tsconfig.json (node side). Omit "types": a "types": ["node"] entry made the Vercel builder print a non-fatal TS2688.
{ "compilerOptions": { "target": "ES2023", "module": "ESNext", "moduleResolution": "bundler",
  "strict": true, "noEmit": true, "skipLibCheck": true, "verbatimModuleSyntax": true,
  "allowImportingTsExtensions": true, "rewriteRelativeImportExtensions": true, "erasableSyntaxOnly": true },
  "include": ["api", "server", "shared", "scripts", "tests", "vite.config.ts"] }
```
```ts
// api/tricount.ts
import { handleRequest } from '../server/handler.ts';
export default { fetch: (request: Request) => handleRequest(request, { env: process.env, fetch }) };
```
Evidence: extensionless imports built but the built function threw `ERR_MODULE_NOT_FOUND ... server/handler`; with `.ts` specifiers the builder emitted `from '../server/handler.js'` and the built function returned 200. `"type": "module"` is set in `package.json`. Because Node type stripping runs the same files, `scripts/capture.ts` can import `server/*.ts` directly. Keep server-side code erasable-syntax only (no enums, no parameter properties).

### Pattern 2: Proxy validation order (fail closed, cheapest first)
1. Method must be GET, else 405 with `Allow: GET`.
2. Only the `token` query param is allowed (reject extras; stops cache-busting and probing), else 400.
3. Token matches `^t[A-Za-z0-9]{6,64}$` (STACK default; finalize against the real token in the spike). Never change case.
4. Token must be in `TRICOUNT_ALLOWED_TOKENS` (comma list, each entry trimmed). Empty or unset list means reject everything (500 `PROXY_NOT_CONFIGURED`), never "allow all". This gate runs before any upstream call and a test must assert zero `fetch` calls.
5. Credentials env present, else 500 `PROXY_NOT_CONFIGURED` (details to logs, never to the response).
6. Optional in-memory per-token snapshot cache, 30-60 s TTL, with in-flight request dedupe. Protects the unofficial API from refresh storms with no dependency.
7. Session: module-level, lazy, single-flight (`inflight ??= login().finally(...)`), 7-day lifetime (`session_timeout: 604800`) refreshed after ~6 days; on upstream 403 drop it, re-login once, retry once, never loop.
8. One upstream data call: `GET {BASE}/v1/user/{userId}/registry` with `URLSearchParams({ public_identifier_token })`. Host and path are constants. Every upstream call gets `AbortSignal.timeout(10_000)`.
9. Project to Snapshot v1; 10. `snapshotSchema.parse` the output as a guard before returning.

Response headers: `Content-Type: application/json`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`. No CORS headers at all (same origin).

Error contract (client switches only on `error.code`; HTTP status is secondary):

| Condition | HTTP | `error.code` |
|-----------|------|--------------|
| non-GET | 405 | `METHOD_NOT_ALLOWED` |
| missing/extra params, bad token format | 400 | `INVALID_TOKEN` |
| token not in allowlist | 403 | `TOKEN_NOT_ALLOWED` |
| missing/invalid env | 500 | `PROXY_NOT_CONFIGURED` |
| upstream OK but no Registry (`Response: []`) | 404 | `TRICOUNT_NOT_FOUND` |
| upstream 422 (either variant) | 502 | `UPSTREAM_CLIENT_OUTDATED` |
| upstream 429 | 503 | `UPSTREAM_RATE_LIMITED` |
| login 400/401/403, or 403 after one re-login | 502 | `UPSTREAM_AUTH` |
| network error, timeout, 5xx | 503 | `UPSTREAM_UNAVAILABLE` |

Log status codes and error codes only. Never log URLs containing tokens, bodies, or any credential.

### Pattern 3: Upstream auth and read call (all facts below are live-verified or cited)
- Base `https://api.tricount.bunq.com`. Headers per request: `User-Agent` (env, default constant), `app-id`, a fresh `X-Bunq-Client-Request-Id` UUID, `X-Bunq-Client-Authentication` [CITED: raw.githubusercontent.com/elrandar/tricount-api/main/src/tricount/client.py]. Default UA constant quoted from that file: `com.bunq.tricount.android:RELEASE:14.10.1:500004160:ANDROID:13:C`.
- Login: `POST /v1/session-registry-installation`, header `X-Bunq-Client-Authentication: <device token>`, body `{ "app_installation_uuid": <TRICOUNT_APP_ID>, "device_description": "Android" }`; the public key can be omitted on re-login [VERIFIED: CLAUDE.md "Tricount Auth" live probe, 2026-12-29]. Response is `{ "Response": [ {...single-key objects...} ] }`; merge by key, never by position. Read `Token.token` (session) and `UserPerson.id` [CITED: API.md, client.py `authenticate()`].
- Read: `GET /v1/user/{userId}/registry?public_identifier_token=<t>`; find the `Response` item with a `Registry` key; empty array means not found [CITED: client.py `get_tricount`; VERIFIED live per CLAUDE.md].
- Wrapper handling, per `Tricount.from_dict` in client.py: each `memberships` item is a wrapper object (iterate its keys, take the inner value); each `all_registry_entry` item is a wrapper and only the `RegistryEntry` key is an entry. Payer: `membership_uuid_owner`, else the `uuid` of the first value of `membership_owned`. Member name: `alias.display_name`, which falls back to the member uuid when absent. Dates are plain strings, never parsed upstream [CITED: client.py].
- Do not call `registry-synchronization`; it joins the proxy identity to the tricount (write capability) [CITED: CLAUDE.md "What NOT to Use"].

### Pattern 4: Snapshot v1 contract (minimal for Phase 1)
```ts
// shared/snapshot.ts (zod 4). Strings stay strings so unknown enum values survive.
export const snapshotSchema = z.object({
  schema: z.literal(1),
  fetchedAt: z.string(),                       // ISO, set by the proxy when it read upstream
  registry: z.object({ title: z.string(), currency: z.string() }),
  members: z.array(z.object({ uuid: z.string(), name: z.string(), status: z.string() })),
  entries: z.array(z.object({
    id: z.string(),                            // entry uuid (fall back to numeric id if uuid is absent: spike)
    date: z.string(),                          // raw "YYYY-MM-DD HH:MM:SS.ffffff", untouched
    description: z.string(),
    typeTransaction: z.string(),               // NORMAL | INCOME | BALANCE | anything else
    status: z.string(),                        // ACTIVE | INACTIVE | SETTLED | anything else
    amount: z.object({ value: z.string(), currency: z.string() }),
    payerUuid: z.string(),
  })),
  diagnostics: z.object({ dropped: z.number(), totalUpstreamEntries: z.number() }),
});
```
Drop attachments, gallery, `alias.pointer` (can be an email or phone), numeric ids, allocations, `amount_local`, categories. Rule: an entry missing `uuid`/`date`/`amount.value` is dropped and counted in `diagnostics.dropped`; the UI warns when `dropped > 0` so totals are never silently under-reported. The spike still tallies `category`, `category_custom`, `amount_local` and allocations from the raw capture to inform Phases 2-3.

### Pattern 5: Pure domain layer (no React, DOM, fetch, storage, clock)
- `money.parseDecimalToMinor("-395.00") → -39500` by string split, for EUR 2 decimals; accepts `"-507"`, `"15.5"`, `"0"`; rejects non-numeric with a typed error.
- `normalize(snapshot) → Ledger`: `kind` = `expense | income | transfer | unknown`; `amountMinor` for an expense is `-parsed` (no `Math.abs`, so a positive NORMAL entry reduces spending exactly as the signed sum would); a currency different from the registry currency becomes `unknown`; `diagnostics.statusCounts`, `kindCounts`.
- Status policy is one constant block, finalized by the spike: `COUNTED_STATUSES = ['ACTIVE']`, `HIDDEN_STATUSES = ['INACTIVE']`, unknown statuses counted and shown in diagnostics. `SETTLED` meaning is unverified [ASSUMED].
- `totalSpent` = sum of `amountMinor` over `kind === 'expense'` and counted status. `incomeExcludedCount` = count of INCOME entries (drives "N ingresos excluidos"). BALANCE rows are listed with a "Liquidación" badge and contribute 0.
- Dates: `date.slice(0, 10)` and `slice(0, 7)`; never construct a `Date` for bucketing.
- `sortExpenses(rows, { by: 'date' | 'amount', dir })` with explicit tie-breakers (date then id); `groupByMonth(rows)` returns `{ month, total, rows }[]`; invariant: sum of month totals equals `totalSpent`.
- Formatting module (one place): see Code Examples.

### Pattern 6: Query + storage (D-05, D-06, D-07, D-08)
- `useQuery({ queryKey: ['snapshot', token], queryFn, initialData: cached?.snapshot, initialDataUpdatedAt: cached?.savedAtMs, staleTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false })`. With `initialData` and no `staleTime` "the query will immediately refetch when it mounts" [CITED: tanstack.com guides/initial-query-data], which is the quiet background refresh. Note `initialData` is persisted to the query cache, so pass only complete data.
- Failure with cached data: `data` stays the last successful result and `isRefetchError` is true [CITED: tanstack.com reference/useQuery]; render the yellow banner plus list. With no data, render the message in place of the list.
- Do not rely on the default `retry: 3`; D-08 forbids auto-retry on 429, and the default would retry a 429 three times [CITED: tanstack.com guides/query-retries].
- Persist the snapshot inside `queryFn` after a successful zod parse (no effect needed). `fetch(url, { cache: 'no-store' })` so the browser HTTP cache never masks an explicit refresh.
- "Actualizado hace X" is computed from `snapshot.fetchedAt`, not `dataUpdatedAt`, so cached data shows its true age. A `useNow(60_000)` tick re-renders it.
- Client cooldown on "↻ Actualizar" (about 30 s) plus the server TTL cache keep rate-limit exposure low.
- localStorage keys: `eb:app` (Zustand persist, `version: 1`, `partialize` to `activeToken`), `eb:snap:<token>` (disposable; wrap `setItem` in try/catch for quota and Safari private mode, and drop silently). The token is case-sensitive and used verbatim in keys.

### Pattern 7: Local development without spending the rate limit (D-17)
A dev-only Vite plugin (`apply: 'serve'`) mounts `/api/tricount`. Default: serve `.private/snapshot.json`, falling back to a committed synthetic fixture. With `TRICOUNT_LIVE=1`: `process.loadEnvFile('.private/tricount-creds.dev.env')` (available on Node 24 [VERIFIED: local, `typeof process.loadEnvFile === 'function'`]) then `server.ssrLoadModule('/api/tricount.ts')` and call its `fetch`. [VERIFIED: local probe, Vite 8.4.6 returned the handler's JSON through the middleware]. The fixture path never exists in `api/`, so the production function has no fixture switch. Dev error scenarios (422/429/allowlist) are covered by component tests with a mocked `fetch`, not by extra dev flags.

### Anti-Patterns to Avoid
- Generic pass-through or `rewrites` to the upstream host (exposes write endpoints).
- `registry-synchronization` for reads; registering from inside the function.
- `VITE_*` for any credential; importing `server/` from `src/`.
- `new Date(upstreamString)` for bucketing; `parseFloat` or `Math.abs` on amounts.
- Strict Zod on the raw upstream payload (one drifted field blanks the app): extract tolerantly, validate only the projected output.
- Silent entry drops, silent status filtering, or a default-allow allowlist.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| RSA key generation | Custom crypto | `node:crypto` `generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'pkcs1', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } })` | Registration accepted this format live; the private key is discarded |
| Query cache, SWR, loading/error state | `useEffect` fetch state machine | TanStack Query | Races, StrictMode double effects, retained data on error |
| Versioned persistence | Raw localStorage JSON | Zustand `persist` (`version`, `partialize`) for app state | Migration hooks built in |
| Spanish number/date/relative-time formatting | Manual string building | `Intl.NumberFormat`, `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat` | Locale rules, NBSP before the euro sign |
| Env file loading in scripts and dev server | `dotenv` | `process.loadEnvFile` / `node --env-file` | Built into Node 24 |
| Running TS scripts | `tsx`, `ts-node` | Node 24 native type stripping | Verified with `.ts` import specifiers |
| UUIDs | Custom generators | `crypto.randomUUID()` | Built in |

**Key insight:** the only code that must be written carefully is the money/date/kind normalizer and the proxy gate; everything else is configuration of standard tools.

## Common Pitfalls

### Pitfall 1: Lockfile points at the private CodeArtifact registry
**What goes wrong:** this machine's global `~/.npmrc` sets `registry` to a Qualio AWS CodeArtifact repository (`npm config get registry` printed the CodeArtifact URL; `npm view` failed with a login error). A `package-lock.json` generated here embeds those `resolved` URLs, and Vercel cannot fetch them.
**How to avoid:** the very first commit includes a project `.npmrc` containing `registry=https://registry.npmjs.org/` (no secrets), generated before the first `npm install`; verify with `grep -o '"resolved": "https://[^/]*' package-lock.json | sort -u` returning only `registry.npmjs.org`.
**Warning signs:** Vercel install failing with 401/ENOTFOUND; `npm view` errors locally.

### Pitfall 2: Extensionless relative imports in `api/` (runtime-only failure)
**What goes wrong:** the build succeeds and tsc passes, then the function throws `ERR_MODULE_NOT_FOUND`. [VERIFIED: local probe]
**How to avoid:** Pattern 1 (`.ts` specifiers plus the two tsconfig options). Add a CI/local check that runs the built function: `vercel build` then import `.vercel/output/functions/api/tricount.func/api/tricount.js` in Node (the probe did exactly this). The first deploy smoke curl is the authoritative test.

### Pitfall 3: es-ES does not group four-digit numbers
**What goes wrong:** `new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(1234.5)` returns `"1234,50 €"`; D-10's example is `"1.234,50 €"`. [VERIFIED: Node 24.19.0 local run]
**How to avoid:** pass `useGrouping: 'always'` (returns `"1.234,50 €"` and `"12.345,50 €"`). Treat the D-10 and INS-10 examples as the requirement. Tests assert the exact strings. The separator before `€` is a non-breaking space.

### Pitfall 4: Month header copy
`Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })` returns `"diciembre de 2026"`, not `"diciembre 2026"`. Compose the label from month-only formatting plus the year: `monthName + ' ' + year`, with `timeZone: 'UTC'` and the instant built by `Date.UTC(y, m - 1, 1)` so no timezone shifts it. Row dates: `{ day: 'numeric', month: 'short', timeZone: 'UTC' }` gives `"29 dic"`. [VERIFIED: local run]

### Pitfall 5: Credentials printed by the registration script
**What goes wrong:** D-13 has the user run `! npm run register`, whose output lands in the chat.
**How to avoid:** the script prints no secret values, only the file path, the variable names written, and next steps. Create the creds file with `flag: 'wx'` and `mode: 0o600` before calling the network so it refuses to run twice and a write failure cannot happen after the one-way POST; leave a `PENDING` marker the script rewrites on success, and refuse to run if the file exists. Support `--out .private/tricount-creds.dev.env` for the separate dev installation (D-17). Keep it free of relative imports (Node type stripping needs explicit extensions; a self-contained script avoids the issue). Give the user two non-printing ways to load Vercel env: dashboard "Import .env" (marks each variable's type; choose Secret) [CITED: vercel.com/docs/environment-variables], or `vercel env add NAME production --type secret` [CITED: vercel.com/docs/environment-variables CLI flags table]; piping the value via stdin is [ASSUMED] and should be confirmed by the user.

### Pitfall 6: Env var edits do not apply to the running deployment
"After changing a variable, redeploy your project... Existing deployments keep their original values, even when a function reads the variable at runtime." [CITED: vercel.com/docs/environment-variables]. Success criterion 5 therefore means edit `TRICOUNT_USER_AGENT`, redeploy, done. Write this runbook in the README. Redeploying also creates fresh instances, which is the practical way to test the cold-start path.

### Pitfall 7: TypeScript 7 removed `baseUrl`
The shadcn Vite guide says to add `baseUrl` and `paths`; TS 7.1.2 fails with `TS5102: Option 'baseUrl' has been removed`. Use `paths` alone (`"@/*": ["./src/*"]`) in `tsconfig.app.json` [VERIFIED: local run]. Check whatever `shadcn init` writes. Functions ignore path mappings, so keep `api/` and `server/` on relative imports.

### Pitfall 8: Truncated or paginated registry silently under-reports
The envelope may contain a `Pagination` object whose fields are undocumented [CITED: API.md]; the Python client does no pagination at all [CITED: client.py]. Pagination of `all_registry_entry` is unverified [ASSUMED: it is likely not applied]. Round counts (50, 100, 200) are a truncation signal. The spike prints the `Pagination` keys and the entry count; the reconciliation checkpoint compares the count to the Tricount app.

### Pitfall 9: Counting the wrong rows
BALANCE and INCOME must never enter spending. `status` values beyond ACTIVE are unverified. Do not use `Math.abs` over everything. Surface unknown kinds/statuses in diagnostics rather than throwing.

### Pitfall 10: npm 11.17 blocks install scripts by default
During probe installs npm printed `allow-scripts` warnings for `esbuild` and `fsevents` postinstall scripts. None of the Phase 1 dependencies are required to run lifecycle scripts, but do not add the `vercel` CLI as a project dependency (it pulls esbuild); the user runs `vercel` globally or via `npx`.

### Pitfall 11: Token appears in the request URL
`?token=` places the share token in Vercel request logs. Accepted by the locked route shape; mitigate by never logging it yourself and by treating the allowlist as the real gate. [ASSUMED: Vercel includes the query string in request logs.]

### Pitfall 12: Preview deployments may be behind Vercel login
[ASSUMED] Vercel's default deployment protection puts preview URLs behind authentication, so a curl matrix is easiest against Production or with the user's browser session. Preview needs its own env vars (including the allowlist and a Preview-scoped Secret).

## Code Examples

### Token parsing (browser, pure)
```ts
const TOKEN = /^t[A-Za-z0-9]{6,64}$/;          // finalize length against the real token in the spike
export function parseTricountInput(raw: string): string | null {
  const s = raw.trim();
  if (TOKEN.test(s)) return s;                  // bare token, case preserved
  try {
    const u = new URL(s);
    if (u.hostname !== 'tricount.com' && u.hostname !== 'www.tricount.com') return null;
    const last = u.pathname.split('/').filter(Boolean).at(-1) ?? '';
    return TOKEN.test(last) ? last : null;      // tolerates /es/tXXXX, trailing slash, ?query, #hash
  } catch { return null; }
}
```
The real share-link shape (language prefix, host variants) could not be confirmed by search [ASSUMED]; the user's actual link is the test input in the spike.

### Money
```ts
export function parseDecimalToMinor(value: string, decimals = 2): number {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!m) throw new Error(`invalid amount: ${value}`);
  const frac = (m[3] ?? '').padEnd(decimals, '0');
  if (frac.length > decimals) throw new Error(`too many decimals: ${value}`);
  const minor = Number(m[2]) * 10 ** decimals + Number(frac || '0');
  return m[1] ? -minor : minor;
}
```
Table tests: `"-507"→-50700`, `"-395.00"→-39500`, `"15.5"→1550`, `"0"→0`, `"-0.05"→-5`, `"abc"` throws.

### Formatting (verified outputs in comments)
```ts
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
eur.format(123450 / 100);                                   // "1.234,50 €" (NBSP before €)
const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' });
const monthLabel = (ym: string) => { const [y, m] = ym.split('-').map(Number);
  return `${monthName.format(Date.UTC(y, m - 1, 1))} ${y}`; };   // "diciembre 2026"
const rel = new Intl.RelativeTimeFormat('es', { numeric: 'auto' }).format(-2, 'hour'); // "hace 2 horas"
```

### Dev plugin skeleton
```ts
// vite.config.ts (excerpt). Verified end to end with Vite 8.4.6.
function tricountDevApi(): Plugin {
  return { name: 'tricount-dev-api', apply: 'serve', configureServer(server) {
    server.middlewares.use('/api/tricount', async (req, res) => {
      const request = new Request(new URL(req.originalUrl ?? req.url ?? '/', 'http://localhost'), { method: req.method });
      const mod = await server.ssrLoadModule('/api/tricount.ts');   // live mode; fixture mode reads .private/snapshot.json
      const response: Response = await mod.default.fetch(request);
      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await response.arrayBuffer()));
    });
  } };
}
```

### Bundle leak check (generic, needs no secrets)
```bash
npm run build && ! grep -rEl 'api\.tricount\.bunq\.com|X-Bunq|session-registry' dist
```
Plus, locally, grep `dist/` for the actual values in `.private/*.env`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Register an installation on every cold start | Register once; log in with the stored device token | 2026-12-19 (UUID single-use) | Registration is a local one-way script [CITED: PROJECT.md context; client.py `CredentialsNotReusableError` path] |
| `(req, res)` Node handlers | Web `export default { fetch(request) }` | Current Vercel docs | Use the Web handler [CITED: vercel.com/docs/functions/runtimes/node-js] |
| `baseUrl` in tsconfig | `paths` only | TypeScript 7 | `baseUrl` is a hard error [VERIFIED: local] |
| "Sensitive" env type | "Secret" (legacy Sensitive treated as Secret) | Vercel docs 2026-10-08 | Use `--type secret` [CITED: vercel.com/docs/environment-variables/sensitive-environment-variables] |

**Deprecated/outdated:** Edge runtime for this proxy; `now.json`; Vercel Cron; the Tricount UA `com.tribab.tricount.android` prefix (rejected since 2026-12-13 per project research).

## Spike Checklist (user-run `npm run capture`; prints aggregates only)

The capture script reads `.private/tricount-creds.dev.env` itself and writes `.private/registry.raw.json` (redacted: remove `alias.pointer`, attachments, gallery) and `.private/snapshot.json`. Its console output must contain counts, enum values and byte sizes only (no descriptions, names, uuids, tokens). Record the answers in a committed `01-SPIKE.md` that contains no real token, name or description.

1. Top-level `Response` item keys, `Pagination` keys, `all_registry_entry` length versus the Tricount app's entry count; flag round numbers.
2. Tally of `type_transaction`, `status`, and their pairs; sign tally per type (NORMAL positive count, INCOME and BALANCE sign); whether deleted entries appear (INACTIVE present?) and what `SETTLED` rows are.
3. Currency tally versus registry currency; count of entries with `amount_local`.
4. Date format regex over all entries; min and max date; the 3-4 entries nearest midnight (print date and amount only) for the user to compare with the app, to decide whether upstream timestamps are UTC or local.
5. Owner shape counts (flat `membership_uuid_owner` versus nested `membership_owned`), allocation member shape, whether `uuid` exists on every entry, whether `display_name` is real or the uuid fallback (boolean only).
6. Population of `category` / `category_custom` (counts by value).
7. Raw JSON bytes versus projected snapshot bytes versus the 4.5 MB cap [CITED: vercel.com/docs/functions/limitations]; my pre-spike estimate for the projection is roughly 250 KB for 900 entries [ASSUMED].
8. Candidate totals under each status policy (NORMAL+ACTIVE; plus SETTLED) and counts, for the human reconciliation against the app.
9. Real token length and charset to finalize the regex; the real share-link shape.
10. On the deployed function (not just locally): that Vercel egress reaches the API (a deployed live call succeeds), cold-start login latency, total latency.

Human checkpoint (`checkpoint:human-verify`): user reads "total spent" and entry count in the Tricount app and compares with the app's computed total to the cent; mismatch triggers a policy change in the constants block, not new code paths.

## Test Strategy

`workflow.nyquist_validation` is `false` in `.planning/config.json`, so no Validation Architecture matrix is produced. The notes below are the testing approach the planner needs. The repo has no test infrastructure yet (greenfield), so framework setup is Wave 0.

- **Vitest 5 projects** [CITED: vitest.dev/guide/projects]: a `node` project (domain, server, shared, storage, scripts) and a `dom` project (jsdom, `*.dom.test.tsx`); each project needs a unique `name`; since Vitest 5 `extends` defaults to true. Quick run: `vitest run --project node`; full: `vitest run`.
- **Committed synthetic fixtures** (`tests/fixtures/synthetic-registry.json`, `synthetic-snapshot.json`) cover NORMAL, INCOME, BALANCE, INACTIVE, an unknown status, `"-507"`, `"-395.00"`, `"15.5"`, nested and flat owner shapes, and a dropped entry. The real fixture is git-ignored (public repo), so real-fixture tests use `describe.skipIf(!existsSync('.private/snapshot.json'))`; CI and partner clones never depend on it.
- **Handler tests** with an injected stub `fetch`: 405; extra param; bad token; non-allowlisted token with **zero** upstream calls; empty allowlist; missing env; happy path projects only allowed fields and the response JSON contains none of the fake app id, device token or session token; 422 → `UPSTREAM_CLIENT_OUTDATED`; 429 → `UPSTREAM_RATE_LIMITED` and no retry; 403 once → exactly one re-login and one retry; two concurrent requests → one login (single-flight); `Response: []` → 404; configured UA header is sent; upstream timeout → `UPSTREAM_UNAVAILABLE`.
- **Domain tests:** money table, token parse table, kind/status policy, total equals the sum, month totals sum to the total, sort stability and tie-breaks, es-ES format strings (`"1.234,50 €"`, `"diciembre 2026"`, `"29 dic"`).
- **Component tests (dom):** paste box (link and bare token accepted, D-04 message on bad input and on `TOKEN_NOT_ALLOWED`), list grouping and month totals, sort toggle removes headers, greyed rows with badges, banner with stale data on error, no auto-retry on 429, "Actualizado hace X".
- **Repo checks:** bundle-leak grep (above); `git check-ignore -v .private/x .env.local .tricount-creds.env`; `git ls-files` shows no `.private`, `.env*`; lockfile registry host check.
- **Live, human, end-of-phase** (`human_verify_mode: end-of-phase`): curl matrix against the deployed URL (wrong method, extra param, non-allowlisted token must return without hitting Tricount, valid token), redeploy-then-first-request (cold start with env creds only), bogus `TRICOUNT_USER_AGENT` drill then fix by env edit plus redeploy, reconciliation against the Tricount app.

## Security Domain

`security_enforcement` is enabled (ASVS level 1, block on high).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | The app has no accounts; the allowlisted proxy is the gate (REQUIREMENTS "Out of Scope") |
| V3 Session Management | no (own) | Upstream session token is server-memory only and never leaves the function |
| V4 Access Control | yes | Server-side token allowlist, fail closed, checked before upstream |
| V5 Input Validation | yes | Strict token regex, allowed-params check, Zod on projected output and in the browser, `URLSearchParams` for the upstream URL |
| V6 Cryptography | yes (script only) | `node:crypto` key generation; no custom crypto; private key discarded |
| V7 Error Handling and Logging | yes | Stable error codes; no tokens, URLs or bodies in logs |
| V8 Data Protection | yes | `Cache-Control: private, no-store`; slim projection; no credentials in browser, bundle or storage |
| V13 API | yes | GET only, one route, no CORS headers, no pass-through |
| V14 Configuration | yes | Secrets only in Vercel Secret env vars; public repo hygiene (`.gitignore` before creating files) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Open relay to write endpoints | Elevation of privilege | One hard-coded upstream GET; no `registry-synchronization`; method restriction |
| Strangers burning the couple's identity and 429 budget | Denial of service | Allowlist, TTL cache, single-flight, client cooldown, no retry on 429 |
| Credential leakage via `VITE_`, bundle, git, logs, responses | Information disclosure | Plain `TRICOUNT_*` names, bundle grep, `.private/` ignored first, redacted logging, response-leak unit test |
| SSRF or upstream path injection through the token | Tampering | Regex plus allowlist, constant host/path, `URLSearchParams` |
| Stored XSS via expense descriptions | Tampering | React text rendering only; never `dangerouslySetInnerHTML` |
| Real data committed to the public repo | Information disclosure | `.private/` ignored, synthetic committed fixtures, pre-commit `git status` check (D-14) |
| Stale-data misread after upstream failure | Repudiation / integrity | Banner states reason and age (D-07) |

## Runtime State Inventory

Not applicable: greenfield phase, no rename or migration.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Build, scripts, tests | yes | v24.19.0 | none needed (matches `engines` 24.x) |
| npm | Install | yes | 11.17.0, but default registry is private CodeArtifact | Project `.npmrc` with the public registry (mandatory) |
| git | Commits, ignore checks | yes | system | none |
| gh CLI | Optional PR tooling | yes | `/opt/homebrew/bin/gh` | none |
| Vercel CLI | Local `vercel build`, `vercel env`, deploy | no global install | probe used 69.10.0 from a scratch dir | `npx vercel@69.10.0` run by the user; project is deployed by the GitHub integration (D-15) |
| Vercel account and linked project | Deploy, env vars | unknown (human action) | — | blocks the deployment tasks; the user connects the repo |
| Tricount API reachability | Spike | verified live per CLAUDE.md on 2026-12-29 from a local machine | — | Fixture-driven dev; deployed reachability must be verified in the spike |
| Real tricount token | Allowlist, spike | user-held | — | Blocks the live spike and reconciliation |

**Missing dependencies with no fallback:** Vercel project connection and the real token (both human actions).
**Missing dependencies with fallback:** Vercel CLI (use `npx`).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `SETTLED` entry status meaning is unknown; default policy counts only ACTIVE | Pattern 5 | Totals off from the app; resolved by the reconciliation checkpoint |
| A2 | The registry `all_registry_entry` is not paginated or truncated | Pitfall 8 | Under-reported totals; spike counts versus the app |
| A3 | Projected payload is roughly 250 KB for 900 entries | Spike item 7 | Low risk (cap is 4.5 MB); spike measures |
| A4 | Vercel request logs include the query string | Pitfall 11 | Token visible in the owner's logs only; low impact |
| A5 | Preview deployments are behind Vercel auth by default | Pitfall 12 | Verification step must use a browser session or Production |
| A6 | Piping a value to `vercel env add` via stdin works | Pitfall 5 | User uses the dashboard import instead |
| A7 | Share-link variants (language prefix, host variants) beyond `https://tricount.com/t...` | Code Examples | Parser rejects a valid link; spike checks the real link |
| A8 | Entry `uuid` exists on every entry; `display_name` is real | Pattern 4 | Fallback to numeric `id` / generic member labels; spike checks |
| A9 | `SETTLED`/`INACTIVE` hidden-versus-shown behavior matches the Tricount app list | Pattern 5 | List count differs from the app; spike reconciles |
| A10 | The Vercel builder behaves in production as the local `vercel build` did | Pattern 1 | First deploy smoke curl catches it |

## Open Questions

1. **Which entries count toward the "entry count" in the header (D-02) and the "matches Tricount" check?**
   - What we know: the app shows a list; BALANCE and INCOME are shown greyed (D-11); INACTIVE presumably hidden.
   - What's unclear: whether the app's own count includes settlements and income.
   - Recommendation: the spike prints counts per kind and status; the user states which count the app shows. The user rules on the definition.
   - **RESOLVED (D-18):** the counting policy and the entry-count definition are decided during execution at the counting-policy checkpoint (plan 01-07), by comparing candidate totals and counts with the Tricount app on real data; the chosen policy is recorded in that plan's SUMMARY.
2. **Should the `?token=` share token be treated as a secret in env (Secret type) for `TRICOUNT_ALLOWED_TOKENS`?**
   - What we know: tokens act as bearer secrets for the tricount.
   - What's unclear: the user's preference; the CONTEXT only names the variable.
   - Recommendation: Secret type; user confirms.
   - **RESOLVED (D-19):** `TRICOUNT_ALLOWED_TOKENS` is stored as a Vercel env var of type Secret.
3. **Function region.** Hobby allows one region [CITED: vercel.com/docs/functions/configuring-functions/region]; default is `iad1`. Suggest a European region (for example `cdg1`) via `vercel.json` `"regions"`, but whether Tricount's backend or egress prefers one is unmeasured; the spike measures latency. User ruling or accept the recommendation.
   - **RESOLVED (D-20):** the `/api/tricount` function runs in Vercel region `cdg1` (Paris).

The user ruled on all three questions; the rulings are recorded as D-18, D-19 and D-20 in 01-CONTEXT.md.

## Sources

### Primary (HIGH confidence)
- Local probe (scratchpad, not in repo), 2026-12-29: `vercel build` 69.10.0 with TypeScript 7.1.2, Vite 8.4.6, Vitest 5.1.2, Node 24.19.0 (import extensions, zod bundling, Vite plus `api/` output routes, dev middleware, `baseUrl` removal, `types` diagnostic).
- Local Node 24.19.0 experiments: `Intl` es-ES formats, native TS type stripping, `process.loadEnvFile`.
- npm registry (`--registry https://registry.npmjs.org`): versions and engines for all packages above.
- `.claude/CLAUDE.md` Tricount auth table (live probe, 2026-12-29), `01-CONTEXT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `.planning/research/{ARCHITECTURE,PITFALLS,SUMMARY}.md`.

### Secondary (MEDIUM confidence, official docs fetched today)
- https://vercel.com/docs/functions/runtimes/node-js (handlers, TS support, one function per `api/` file, no path mappings or project references)
- https://vercel.com/docs/runtime-cache and https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package (`getCache` API, 2 MB items, team-shared on Hobby, regional and ephemeral)
- https://vercel.com/docs/environment-variables and https://vercel.com/docs/environment-variables/sensitive-environment-variables (redeploy rule, Config/Secret, CLI flags)
- https://vercel.com/docs/functions/limitations (4.5 MB response, `FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE`) and https://vercel.com/docs/functions/configuring-functions/region (Hobby single region)
- https://vercel.com/docs/frameworks/frontend/vite
- https://tanstack.com/query/latest/docs/framework/react/guides/initial-query-data, .../query-retries, .../reference/useQuery
- https://vitest.dev/guide/projects; https://ui.shadcn.com/docs/installation/vite
- https://github.com/elrandar/tricount-api (`API.md`, `src/tricount/client.py`): UA constant, headers, wrapper keys, enums (reverse-engineered, unofficial)

### Tertiary (LOW confidence)
- Community threads on `ERR_MODULE_NOT_FOUND` in Vercel ESM functions (corroborated by the local probe).
- A search for the Tricount share-link format and for pagination behavior found nothing authoritative.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (registry versions read today; toolchain exercised in a local probe)
- Architecture and Vercel packaging: HIGH for the import convention and local build; MEDIUM until the first real deploy
- Upstream payload semantics (status, pagination, timezone, size): LOW-MEDIUM, deliberately deferred to the spike
- Pitfalls: HIGH for items verified locally, MEDIUM for upstream behavior

**Research date:** 2026-12-29
**Valid until:** 2027-01-28 for the stack (fast-moving versions); the Tricount user-agent value is expected to drift sooner
