# Technology Stack

**Project:** Expenses Bridge (Spanish-language Tricount insights SPA + one Vercel proxy function: reads plus category-only writes)
**Researched:** 2026-12-29
**Overall confidence:** HIGH for versions and the Tricount auth flow (both verified live today); MEDIUM for a few Vercel/Vite integration details flagged below.

## Headline Decision

**Vite 8 + React 19 + TypeScript SPA, with a single `api/tricount.ts` Vercel Function in the same repo. Not Next.js.**

Why: the app has one screen-set (two tabs), no SSR/SEO need, no server-rendered data, all state in localStorage, and exactly one server endpoint. Next.js 16 would bring an App Router, server/client component boundaries, caching semantics and a heavier build for zero benefit. Vite deploys on Vercel as a static build plus any file in the root `api/` directory becomes a Function (Vercel docs, "Using the Node.js Runtime", lastUpdated 2026-12-16). That is exactly "frontend + one function".

## Recommended Stack

### Core Framework

| Technology | Version (npm latest, verified 2026-12-29) | Purpose | Why | Confidence |
|------------|---------|---------|-----|-----------|
| Vite | 8.4.6 | Build + dev server | Current major (Rolldown-based). Needs Node `^20.19 \|\| >=22.12`. Plain SPA, no framework lock-in. | HIGH |
| @vitejs/plugin-react | 6.4.0 | React transform | v6 peer-requires `vite ^8`; uses oxc, no Babel by default. Do NOT mix with Vite 7. | HIGH |
| React / React DOM | 19.3.1 | UI | Current. Install `react-is@19.3.1` too (Recharts peer, see below). | HIGH |
| TypeScript | 7.1.2 | Typecheck only (`tsc --noEmit`) | TS 7 is the native (Go) compiler, GA since 2026-07-08, shipped as the `typescript` package with the `tsc` bin. Vite/Vitest do not typecheck, so only `tsc` matters and it is fast. The new programmatic API landed in 7.x; our toolchain does not need it (see "What NOT to use"). | MEDIUM-HIGH |
| Node.js (runtime + local) | 26.x (`"engines": {"node": "26.x"}`, `.nvmrc` `26`) | Function runtime + dev | Vercel offers 26.x/24.x/22.x (Node 20 deprecated 2026-10-01). Pin 26.x for native `Temporal` (Node 26.0+; all date code uses Temporal), local dev v26.15.1 via nvm; Vite 8 / Vitest 5 engines accept it. Browsers must provide native Temporal (Chrome 144+, Firefox 139+, Safari/iOS 27.3+); no polyfill — older browsers see an update-your-browser screen. | HIGH |

### Frontend Libraries

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| Tailwind CSS + @tailwindcss/vite | 4.3.5 | Styling | v4 uses the first-party Vite plugin (no PostCSS config, CSS-first `@import "tailwindcss"`). Plugin peer includes vite ^8. |
| shadcn/ui (CLI `shadcn` 4.24.1) + `radix-ui` 1.10.1, `lucide-react` 1.96.0, `clsx` 2.1.1, `tailwind-merge` 3.7.3, `tw-animate-css` 1.5.0 | as listed | Copy-in components: Tabs, Select/Combobox (category picker), Dialog, Table, Badge, Input, Chart wrapper | Components are copied into the repo (no runtime UI framework dependency to upgrade). Covers exactly what we need: tabs, popover/command combobox for categories, dialogs for custom-category CRUD, accessible by default. Use CLI `npx shadcn@latest init` / `add`. |
| Recharts | 3.11.3 | Charts: category breakdown (bar/donut), monthly stacked bars, by-payer | Declarative, React-native, `BarChart` + `<Bar stackId>` gives the stacked-by-category monthly view in ~20 lines; shadcn's `chart` component wraps it (themed tooltips/legends). ~900 expenses = trivial volume, no canvas/WebGL need. Peers: react 16.8-19, **plus `react-is` and `@types/react`**. |
| react-is | 19.3.1 | Recharts peer | With React 19 a mismatched `react-is` breaks Recharts rendering; pin it to the React version. |
| Zustand | 5.1.1 | App state + localStorage persistence | `persist` middleware gives versioned (`version` + `migrate`) localStorage with `partialize`; tiny; no providers. Store shape keyed by tricount token: `{ byToken: { [token]: { categories, nameAssignments, exceptions, confirmed } }, activeToken }`. |
| @tanstack/react-query | 5.109.0 | Fetching `/api/tricount` (loading/error/refetch/stale) | One endpoint, but you get retries, `isFetching` for a "Actualizar" button, and cache for tab switches for free; avoids hand-written `useEffect` fetch logic. Optional: `@tanstack/react-query-persist-client` + `query-sync-storage-persister` (5.109.0) to show last-known expenses instantly/offline. Skip persistence in v1 unless load time bothers you. |
| Zod | 4.6.7 | Validate (a) proxy response DTO in the browser, (b) persisted localStorage blobs on load, (c) upstream Tricount payload in the proxy | Third-party reverse-engineered API will drift; fail loudly at the boundary. Shared `shared/schema.ts` imported by both `src/` and `api/`. |

**Deliberately no library for:** dates (slice `"YYYY-MM-DD HH:MM:SS.ffffff"` to `YYYY-MM`; format with `Intl.DateTimeFormat('es')`), money (parse decimal strings to integer cents, never floats), i18n (Spanish only: one `es.ts` strings module), routing (two tabs = component state, so no SPA rewrite needed and `/api/*` is never shadowed), tables (900 rows render fine; add `@tanstack/react-virtual` 3.15.5 only if profiling shows jank).

### Serverless Proxy (Vercel Function)

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Vercel Function, Node.js runtime, file `api/tricount.ts` | Node 26.x | Single proxy: GET read plus POST category write (Phase 02.1) | Node runtime, **not Edge** (Vercel recommends migrating off Edge; Node gives full `node:crypto`, longer duration, same Fluid Compute pricing). Web-standard handler: `export default { async fetch(request: Request) { ... } }`. |
| `node:crypto` (built-in) | n/a | RSA-2048 key generation, one-time | No dependency. `generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'pkcs1', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } })` produces `-----BEGIN RSA PUBLIC KEY-----` (PKCS1), the format the API wants. **Verified live today: registration accepted it.** |
| `fetch` (built-in) | n/a | Upstream calls | Node 26 global fetch; no `node-fetch`/`axios`. |
| @vercel/functions | 4.0.8 | `getCache()` (Runtime Cache) to share the session token across invocations | Available on all plans incl. Hobby; no database. Entries survive deploys when you choose the key. |
| vercel (CLI) | 69.10.0 | `vercel dev`, `vercel env add/pull`, deploy | Needs Node >= 22. |

`@vercel/node` is NOT needed as a dependency for a Web-standard `fetch` handler (it bundles its own TypeScript 5.9.3 internally, so TS 7 in the project does not interfere with function compilation). Install it only if you want the `VercelRequest`/`VercelResponse` types, which we do not use.

### Database

None. By design: persistence = browser localStorage (user decision); proxy state = env vars + Runtime Cache. Do **not** add Upstash/Vercel KV/Blob/Edge Config (see Alternatives).

### Infrastructure

| Technology | Purpose | Why |
|------------|---------|-----|
| Vercel (Hobby is sufficient) | Static hosting + one Function | Decided by user. Fluid Compute default, 300s max duration (ample), 4.5 MB request/response body cap (see Pitfalls note on payload size). |
| Vercel Environment Variables (type **Secret**) | Tricount credentials | Secret type is write-only after save, available on all plans, supports Development scope now. |
| Vercel CDN `Cache-Control` on the proxy response | Reduce upstream calls (Tricount returns 429 on bursts) | `public, s-maxage=60, stale-while-revalidate=300`; add a cache-busting query param for explicit "Actualizar". |

### Dev Tooling

| Tool | Version | Purpose | Why |
|------|---------|---------|-----|
| Vitest | 5.1.2 | Unit/component tests | Native to Vite 8 (peer `vite ^6.4 \|\| ^7 \|\| ^8`). Needs Node `^22.12 \|\| ^24 \|\| >=26`. |
| jsdom | 31.3.0 | DOM env for component tests | Mature default; happy-dom (21.0.4) is faster but jsdom is the lower-risk choice with Testing Library. |
| @testing-library/react 16.3.3, @testing-library/user-event 14.6.15, @testing-library/jest-dom 8.0.0 | | Component tests | Standard. |
| @vitest/coverage-v8 | 5.1.2 | Coverage | Version must equal vitest. |
| Biome | 2.6.12 (`@biomejs/biome`) | Lint + format in one tool | Avoids the ESLint + typescript-eslint + Prettier stack, and typescript-eslint's dependence on the TS JS API, which is the shakiest part of the TS 7 transition. |
| Playwright | 1.66.1 (`@playwright/test`) | OPTIONAL e2e smoke | Defer; pure-logic + component tests carry this app. Add one smoke test only if a phase needs deploy verification. |

Test strategy (prescriptive): the value is in pure functions (normalize Tricount payload to DTO, cents math, name->category resolution with exceptions, keyword suggestion, monthly/payer aggregation, localStorage migrations), so test those exhaustively with Vitest in `node` environment; test the proxy handler by calling `handler.fetch(new Request(...))` with `vi.stubGlobal('fetch', ...)`. Skip MSW (3.0.13) for this size; stubbing `fetch` is enough.

## Tricount Auth in a Node/TS Function (verified live 2026-12-29)

I ran a throwaway installation against `api.tricount.bunq.com` using UA `com.bunq.tricount.android:RELEASE:14.10.1:500004160:ANDROID:13:C`. Findings:

| Question | Verified result |
|----------|-----------------|
| Does the Node-generated PKCS1 PEM register? | Yes. `POST /v1/session-registry-installation` -> 200 with `Token`, `UserPerson` (id, `session_timeout: 604800`), `TokenDevice`. |
| Is anything signed after registration? | No. Authenticated calls worked with only `X-Bunq-Client-Authentication`. **The RSA private key is never needed; generate, send the public PEM once, discard the private key.** |
| Device-token re-login | `POST` same endpoint with header `X-Bunq-Client-Authentication: <device token>` -> 200, **new** session token, **same** device token. |
| What the re-login body needs | `app_installation_uuid` is **required** (400 "Missing required field" if absent). `client_public_key` can be omitted or be a different key; both accepted. So persist only **app UUID + device token**, not the key. |
| Does re-login invalidate the previous session token? | **No.** Old and new session tokens both returned 200 afterwards. So several Function instances logging in concurrently are safe; the cache is an optimization, not a correctness requirement. |
| `app-id` header on re-login | Not enforced (200 without it); send it anyway to mirror the app. |
| Bad/expired session token | HTTP 403 `"Insufficient authentication."` -> re-login once, retry once. |
| Wrong User-Agent | HTTP 422 `"Invalid client request."` (outdated version gives 422 "please update your app" per upstream docs). |
| Unknown share token on `GET /registry?public_identifier_token=...` | HTTP 200 with `"Response": []` (not a 404). Treat empty array as "token not found". |
| Response CORS | Preflight `OPTIONS` returns Apache 200 HTML with no `Access-Control-Allow-*` (re-confirmed). Proxy is required. |

### Calls the proxy needs (only two)

1. `POST /v1/session-registry-installation` (login).
2. `GET /v1/user/{userId}/registry?public_identifier_token={token}` returns `Response[].Registry` including `all_registry_entry` and `memberships`. The upstream Python client's `get_tricount()` uses exactly this and is documented as read-only. **No `registry-synchronization` (join) call is needed for reading**, and that keeps the proxy provably read-only. (Caveat: this repo's own client treats `membership_uuid_active` as populated only for joined tricounts; we do not need it.)

### One-time registration (a local script, NOT the function)

An installation UUID can be registered only once since 2026-12-19, and a Function cannot persist the resulting device token (env vars are write-only at runtime). So registration is a manual bootstrap script `scripts/register-tricount.ts` (run with `node --experimental-strip-types` or `tsx`):

```ts
import { generateKeyPairSync, randomUUID } from 'node:crypto';

const appId = randomUUID();
const { publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
});
const res = await fetch('https://api.tricount.bunq.com/v1/session-registry-installation', {
  method: 'POST',
  headers: {
    'User-Agent': process.env.TRICOUNT_USER_AGENT ?? DEFAULT_UA,
    'app-id': appId,
    'X-Bunq-Client-Request-Id': randomUUID(),
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ app_installation_uuid: appId, client_public_key: publicKey, device_description: 'Android' }),
});
const items = Object.assign({}, ...(await res.json()).Response); // items are single-key objects, order not guaranteed
console.log(`TRICOUNT_APP_ID=${appId}\nTRICOUNT_DEVICE_TOKEN=${items.TokenDevice.token}`);
```

Then store them (values never in shell history, read from files):

```bash
vercel env add TRICOUNT_APP_ID production,preview --type secret < app-id.txt
vercel env add TRICOUNT_DEVICE_TOKEN production,preview --type secret < device-token.txt
```

Do **not** lose the device token: credentials registered without it cannot log in again; recovery = run the script again (new UUID + key) and replace the env vars. Register a *separate* installation for local dev (`.env.local`, gitignored) rather than trying to pull production secrets (`vercel env pull` does not return Production/Preview Secrets).

### Session handling in the function (no database)

Layered, each layer an optimization over "just log in again" (which is safe, see table):

```ts
// api/tricount.ts (sketch)
import { getCache } from '@vercel/functions';

type Session = { token: string; userId: number };
let memo: { s: Session; exp: number } | undefined;      // warm-instance memo (Fluid Compute reuses instances)
let inflight: Promise<Session> | undefined;             // de-dupe concurrent logins in one instance

async function getSession(force = false): Promise<Session> {
  if (!force && memo && memo.exp > Date.now()) return memo.s;
  if (!force) {
    const hit = await cache().get('session').catch(() => null);   // Runtime Cache, regional, ephemeral
    if (hit) { memo = { s: hit as Session, exp: Date.now() + 3_600_000 }; return hit as Session; }
  }
  return (inflight ??= login().finally(() => { inflight = undefined; }));
}
// login(): POST device-token re-login; on success cache.set('session', s, { ttl: 6 * 86400 }) and set memo.
// On upstream 403 from the registry call: getSession(true) then retry exactly once.
const cache = () => getCache({ namespace: 'tricount' });   // namespace matters: on Hobby all team projects share one cache
```

Rules: TTL = 6 days (session is 7 days, `session_timeout: 604800`); wrap cache calls in try/catch so the function still works when the cache is unavailable (e.g. `vercel dev`; local behaviour of `getCache` not verified); never log tokens; User-Agent from `process.env.TRICOUNT_USER_AGENT ?? DEFAULT_UA` so a 422 is fixed by an env change + redeploy (env var edits require a new deployment to take effect).

Rejected for session storage: Edge Config (runtime is read-only; writing needs the Vercel REST API + token), Upstash Redis / Vercel Blob (new service for a value that is cheap to regenerate), writing back to env vars (not possible at runtime).

### Proxy contract and hardening

- Single route: `GET /api/tricount?token=tXXXX`. Validate `token` against `^t[A-Za-z0-9]{6,64}$` (confirm real token length with the user's link). GET reads; POST writes only the category of one existing expense of an allowlisted tricount; any other method is 405. **Never forward arbitrary paths, methods or fields** (this is what keeps writes limited to categories; the upstream API would otherwise allow edits and deletes by anyone with a token).
- **Normalize in the proxy**, return a slim DTO (`{ title, currency, members: [{id,name}], entries: [{id,date,description,amount,currency,payerId,allocations?,type,category?}] }`) validated with Zod. Reasons: (1) Vercel caps Function request/response bodies at 4.5 MB (`413 FUNCTION_PAYLOAD_TOO_LARGE`) and the raw registry embeds a membership object per entry for ~900 entries (raw size unmeasured, no real token available during research, so treat the risk as real); (2) the browser must never see upstream tokens/user IDs; (3) the frontend is insulated from upstream shape drift. Keep only `type_transaction === 'NORMAL'` and `status === 'ACTIVE'` expense rows plus enough to also exclude `BALANCE` (settlements) and `INCOME`.
- Same-origin only: do **not** set `Access-Control-Allow-Origin`. The SPA and `/api` share the Vercel domain, so no CORS needed, and omitting it stops other sites from using your proxy from a browser.
- Optional but cheap: `ALLOWED_TOKENS` env var (comma list). With one tricount this closes the open-relay concern (anyone discovering the URL could otherwise read any tricount whose token they know, burning your installation's rate limit). If the app is to accept any pasted link, skip the allowlist and rely on the regex.
- Errors: map upstream 422 -> `502 { code: 'UPSTREAM_VERSION' }`, 429 -> `503 + Retry-After`, empty `Response` -> `404 { code: 'TRICOUNT_NOT_FOUND' }` so the Spanish UI can show specific messages.
- Cache: `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`.

### Secrets on Vercel

| Item | Where | Notes |
|------|-------|-------|
| `TRICOUNT_APP_ID`, `TRICOUNT_DEVICE_TOKEN` | Vercel env, type **Secret**, Production + Preview | Secret = write-only after save (cannot be read back; rotate by overwriting). Available to the Function at runtime as `process.env.*`. Never prefix with `VITE_` (Vite inlines `VITE_*` into the browser bundle; the CLI refuses `--type secret` on public prefixes). |
| `TRICOUNT_USER_AGENT` | Env, type **Config** | Non-sensitive, readable, edit when Tricount bumps the minimum app version. |
| `ALLOWED_TOKENS` (optional) | Env, **Config** or Secret | Share tokens are effectively bearer secrets for a tricount; Secret is the safer choice. |
| Local dev | `.env.local` (gitignored), separate installation | `vercel env pull` omits Production/Preview Secrets. |

Preview deployments need their own values (or the proxy 500s on previews). Changes to env vars apply to the next deployment only.

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| App framework | Vite + React SPA + `api/` | Next.js 16.5.3 (App Router) | Brings SSR/RSC/caching model for no benefit; all rendering is client-side from localStorage + one fetch; heavier mental and build cost. Only revisit if the app later needs server-side persistence/auth. |
| App framework | Vite + React | Vite + Nitro / Hono on Vercel | Vercel docs suggest Nitro for API routes in Vite frameworks that lack native support, but a root `api/` file is supported on any project and is zero extra dependencies for ONE endpoint. Move to Hono only if endpoints multiply. |
| Charting | Recharts 3 | Chart.js 4.6.4 / echarts 6.1.0 / d3 7.9.2 / visx / Nivo | Chart.js and ECharts are canvas-imperative (React wrappers needed, theming/stacking by hand); echarts is large; d3/visx = build every chart by hand. Recharts is declarative, covers bar/stacked/pie, and has shadcn theming. Switch only if you need something Recharts cannot do (unlikely here). |
| State | Zustand 5 `persist` | Redux Toolkit / Jotai / raw `useReducer`+localStorage | RTK is overkill; Jotai fine but `atomWithStorage` has weaker migration story; hand-rolled storage re-implements versioning. Zustand `persist` has `version`/`migrate`/`partialize` built in. |
| Fetching | TanStack Query 5 | `useEffect` + `fetch` / SWR | Hand-rolled effects are the classic source of races and missing error/loading states. If you want zero deps, a 15-line `useSyncExternalStore`-free fetch hook is acceptable for a single endpoint (this is the one place the "simplicity" rule could drop a dep). |
| Styling | Tailwind 4 + shadcn/ui | Mantine / MUI / Chakra | Runtime CSS-in-JS/large component kits to theme and bundle for two tabs and a table; shadcn is copy-in and Tailwind-native. |
| Routing | none (tab state) | react-router 8.5.5 / wouter 3.13.0 | No deep links needed; avoids the SPA catch-all rewrite that can shadow `/api`. Add wouter (tiny) if shareable tab URLs are wanted. |
| Session store | Runtime Cache + in-memory + re-login | Upstash Redis, Vercel Blob, Edge Config | Extra service/credentials for a value that can be regenerated for free and whose old copies stay valid. |
| Lint/format | Biome 2.6 | ESLint + typescript-eslint + Prettier | Three tools and a TS-JS-API dependency vs one tool. |
| TS version | TypeScript 7.1 | TypeScript 6.0 (via `typescript@6`) | Fall back to 6.0 only if a tool in the chain needs the old JS API; nothing in this stack does. |
| Runtime | Node.js | Edge runtime / Bun | Edge: discouraged by Vercel, no benefit. Bun: no need. |
| Dates / money | `Intl` + integer cents | date-fns 4.4.0, dayjs, Decimal.js | Data is simple ISO-like strings and 2-decimal EUR; not worth a dependency. |
| i18n | single `es.ts` module | react-i18next 18.0.5 | One language by decision. |

## Installation

```bash
# scaffold (Vite 8 + React + TS template), then:
npm install react@19.3.1 react-dom@19.3.1 react-is@19.3.1 recharts zustand zod @tanstack/react-query @vercel/functions
npm install tailwindcss @tailwindcss/vite clsx tailwind-merge tw-animate-css lucide-react radix-ui
npx shadcn@latest init   # then: npx shadcn@latest add tabs select command popover dialog table badge input chart button

# Dev
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/node \
  vitest @vitest/coverage-v8 jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom \
  @biomejs/biome vercel
```

`package.json` essentials: `"type": "module"`, `"engines": { "node": "26.x" }`, scripts `dev: vercel dev` (runs Vite + the Function together; plain `vite` serves no `/api`), `build: tsc --noEmit && vite build`, `test: vitest`, `lint: biome check`.

Layout: `src/` (SPA), `api/tricount.ts` (thin entry), `shared/` or `server/` outside `api/` for Tricount client + schemas (Vercel makes a Function per file in `api/`, so keep helpers elsewhere), `scripts/register-tricount.ts`.

`tsconfig`: Vercel's Node builder ignores TS "Path Mappings" and "Project References" in function code, so use relative imports in anything `api/` imports. Don't rely on `@/` aliases in shared server code.

## What NOT to Use

- **Next.js** for this app (see Alternatives).
- **Edge runtime** for the proxy: no gain; limits Node APIs.
- **`VITE_` prefix for any Tricount credential**: Vite inlines it into the public bundle.
- **The Python `tricount-api` package** at runtime: out of scope by project decision; only its documented HTTP calls are reimplemented.
- **`registry-synchronization` (join) from the proxy**: unnecessary for reading and it mutates Tricount state (adds your installation to the tricount); also would make the proxy non-read-only.
- **Generic reverse-proxy / `rewrites` to `https://api.tricount.bunq.com`**: would expose write endpoints and cannot inject the User-Agent/auth safely; and Vercel rewrites cannot add the session login logic.
- **Storing the session token or device token in localStorage/browser**: violates the stated constraint.
- **ESLint + typescript-eslint on TS 7** (if you want it later, check JS-API support first).
- **Floating-point money**; parse `"-395.00"` into integer cents.
- **A UI kit with runtime theming** (MUI/Mantine) or a router, for two tabs.
- **Deprecated Vercel patterns**: `now.json`, `@vercel/node` handler signatures `(req, res)` for new code (use the Web `fetch` export), Cron Jobs (not needed).

## Open Questions / Flags for Phases

1. **`getCache()` locally and behavior on Hobby under low traffic**: documented as all-plans and framework-agnostic, but local `vercel dev` behavior was not tested. Code defensively (try/catch, fall through to re-login). Re-login is verified cheap and safe. (MEDIUM)
2. **Raw payload size for ~900 entries**: not measurable without a real token. Normalize in the proxy and check the DTO size when first connecting to the real tricount. (MEDIUM)
3. **Device-token lifetime**: no upstream doc states an expiry. Plan a runbook (re-run the register script, replace the two Secrets, redeploy) and surface a clear Spanish error when re-login returns 400/401/403. (MEDIUM)
4. **Rate limiting (HTTP 429, "ten minutes or more" per upstream troubleshooting)**: mitigated by CDN `s-maxage`, a 6-day session cache, and one fetch per page load/manual refresh. (HIGH that it exists, MEDIUM on thresholds)
5. **Upstream UA drift (422)**: configurable via `TRICOUNT_USER_AGENT`; add a daily or manual check that logs the upstream `scripts/check_api.py` status (https://github.com/elrandar/tricount-api/actions/workflows/api-check.yml) when debugging.
6. **`vercel dev` ergonomics with Vite 8**: expected to work (Vite is auto-detected) but not run here. Fallback: Vite `server.proxy` `/api` -> a locally run function. (MEDIUM)
7. **Vite + root `api/` Function coexistence**: documented under Vercel's Node.js runtime page for any framework; the Vite page itself steers to Nitro for API routes, so verify the first deploy lists `api/tricount` among Functions. (MEDIUM-HIGH)

## Sources

- Live probe against `https://api.tricount.bunq.com` on 2026-12-29 (registration, device-token re-login, concurrent session validity, 403/422 behaviors, empty-registry response, OPTIONS preflight). HIGH.
- Upstream API docs and Python client: https://github.com/elrandar/tricount-api (`API.md`, `src/tricount/client.py`, `docs/troubleshooting.md`). HIGH (corroborated by the live probe).
- npm registry (`registry.npmjs.org/<pkg>/latest`, peerDependencies/engines read directly) for all versions above, 2026-12-29. HIGH.
- Vercel docs: Node.js runtime https://vercel.com/docs/functions/runtimes/node-js (2026-12-16); Vite on Vercel https://vercel.com/docs/frameworks/frontend/vite (2026-12-16); Runtime Cache https://vercel.com/docs/runtime-cache (2026-12-15); Config/Secret env vars https://vercel.com/docs/environment-variables/sensitive-environment-variables (2026-10-08). HIGH.
- Vercel plugin skills (vercel-functions, runtime-cache, env-vars, v0.56.0) for Node 26/24/22 availability, Node 20 deprecation, 4.5 MB payload cap, Edge guidance, `vercel env add --type secret`. MEDIUM-HIGH (secondary, consistent with docs).
- TypeScript 7.0 announcement https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ (2026-07-08); `@vercel/node` 44.0.0 dependency list (bundles `typescript@5.9.3`). MEDIUM-HIGH.
- Recharts 3.0 migration guide https://github.com/recharts/recharts/wiki/3.0-migration-guide. MEDIUM-HIGH. Not verified via Context7 (not available to this agent).
