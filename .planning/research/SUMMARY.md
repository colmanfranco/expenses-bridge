# Project Research Summary

**Project:** Expenses Bridge
**Domain:** Spanish-language, read-only shared-expense insights SPA for one two-person Tricount, plus one thin Vercel proxy function to the unofficial Tricount (bunq) API
**Researched:** 2026-12-29
**Confidence:** MEDIUM-HIGH overall. HIGH on auth flow and package versions (verified live today); HIGH on Vercel platform limits; MEDIUM on upstream payload size, entry types and status semantics (reverse-engineered, not yet checked against the real tricount).

## Executive Summary

Expenses Bridge is a personal lens over one shared Tricount (about 900 EUR expenses since Sept 2024, mostly 50/50 splits, two people). It is not a budgeting app. The narrow loop that matters is: tag expenses, see where the money goes, find the outliers. Reference products (Monarch, Copilot, Splitwise, Tricount's own Insights) all converge on a few patterns that fit here: rules applied to past and future items, a visible "uncategorized" bucket, ranked bars plus a time-series view, and explicit handling of one-off outliers. Tricount's own Insights is a single pie chart with no time, payer or filter dimension, which is the gap this app fills.

The recommended approach is a Vite 8 + React 19 + TypeScript single-page app with one read-only Vercel Function (`api/tricount`) in the same repo, deployed to Vercel. The function holds the Tricount credentials in server-only env vars, logs in with the stored device token (no private key needed after a one-time local registration), performs exactly one upstream GET of the tricount registry, and returns a projected, allowlisted snapshot. Everything else lives in the browser: a pure TypeScript domain core (money as integer cents, dates as strings, names normalized into keys, categories referenced by stable IDs, category resolution derived at read time), with persisted state limited to user-authored facts (name rules, per-expense exceptions, custom categories) in versioned localStorage keyed by tricount token. Stack choices are deliberately small: Zustand persist, TanStack Query, Zod, shadcn/ui on Tailwind 4, Recharts 3, Vitest, Biome.

The key risks are all upstream or storage-related, not UI-related. (1) The Tricount API is unofficial and has changed three times in five weeks: a stale User-Agent returns 422, rate limiting returns 429 with no Retry-After, and an installation UUID can be registered only once, so a lost device token means re-registering. (2) An open proxy would expose write endpoints under the couple's identity, so the proxy must expose exactly one read operation and an optional token allowlist. (3) Totals will be wrong if BALANCE (settlements) or INCOME (refunds) are counted as spending, and money must never go through floats. (4) Tags live only in the browser, so storage versioning, separate keys, and a tag backup path matter more than usual. Mitigations are built into the phase plan below: a Phase 1 spike that settles the open upstream questions against the real tricount before any UI depends on them, and a fixture-driven UI development loop so the rate limit is never burned during development.

## Key Findings

### Recommended Stack

Vite 8 (SPA build and dev) + `@vitejs/plugin-react` 6 + React 19.3 + TypeScript (typecheck via `tsc --noEmit`; TS 7 is the current compiler, MEDIUM-HIGH confidence). One Vercel Function, `api/tricount` on Node 24.x, using the Web-standard `fetch` handler (not Edge, not the `(req, res)` signature). Built-in `node:crypto` and `fetch` only; no HTTP client. `@vercel/functions` (`getCache`) is optional for a shared session cache. Zustand 5 `persist` for app state with `version` + `migrate`. TanStack Query 5 for the one fetch endpoint. Zod 4 as a shared schema in `shared/` imported by both browser and function. Tailwind 4 with `@tailwindcss/vite`, shadcn/ui components (copy-in, Radix-based), Recharts 3 (requires `react-is` pinned to 19.3.1). Vitest 5 + jsdom + Testing Library for tests; Biome for lint and format. No database, no ORM, no router, no i18n library, no date or money library.

**Core technologies:**
- **Vite 8 + React 19 + TS:** SPA with no SSR need; Vercel serves the static build and any `api/` file as a Function. Not Next.js, which adds an App Router model for zero benefit here.
- **Vercel Function (`api/tricount`, Node 24):** the single read-only proxy; keeps credentials server-side.
- **Zustand `persist` + Zod:** versioned localStorage with migrations and boundary validation of persisted blobs and upstream payloads.
- **Recharts 3 + shadcn/ui:** declarative bar and stacked-bar charts and accessible tabs, combobox and dialog components.
- **Vitest + Biome:** pure-function tests carry most of the value; proxy tested by calling its `fetch` handler with a stubbed upstream.

**Critical version and config requirements:**
- `"engines": { "node": "24.x" }`; Vite 8 needs Node `^20.19 || >=22.12`, Vitest 5 needs `^22.12 || ^24 || >=26`.
- `react-is` must match the React version (19.3.1) or Recharts rendering breaks.
- Vitest version must equal `@vitest/coverage-v8` version.
- Never prefix a Tricount credential with `VITE_`; Vite inlines `VITE_*` into the public bundle.
- Vercel's Node builder ignores TS path aliases in function code: use relative imports for anything `api/` pulls in.

**Verified Tricount auth facts (live probe 2026-12-29, these override conflicting claims elsewhere):**
- Registration with a Node-generated PKCS1 PEM public key succeeds (HTTP 200 with a `TokenDevice`).
- After registration, no request signing is needed; the RSA private key can be discarded after registering.
- Re-login is `POST /v1/session-registry-installation` with the device token in `X-Bunq-Client-Authentication`; it returns a new session token and the same device token. It requires `app_installation_uuid` in the body. The `client_public_key` can be omitted.
- Re-login does not invalidate earlier session tokens, so concurrent function instances are safe.
- Session lifetime is 7 days (`session_timeout: 604800`). A bad session token returns 403 "Insufficient authentication": re-login once, retry once.
- Wrong User-Agent returns 422 "Invalid client request" (outdated app version also yields 422).
- An unknown share token on the registry lookup returns 200 with an empty `Response` array, not a 404.
- CORS preflight returns no `Access-Control-Allow-*` headers. A proxy is required.
- Only two upstream calls are needed: login, and `GET /v1/user/{userId}/registry?public_identifier_token=...`. No `registry-synchronization` (join) call is needed for reading. That keeps the proxy structurally read-only.

### Expected Features

**Must have (table stakes):**
- Enter a Tricount link or bare token; the app extracts and remembers it (case preserved).
- Fetch the expense list through the proxy; manual refresh with "last updated" and a Spanish error state; keep last good data visible.
- Category model with stable IDs: 10 predefined categories (transporte, viajes y alojamiento, ocio, regalos, supermercado, restaurantes, hogar, deporte, salud, otros), plus custom create, rename and delete. Delete shows a count-based confirmation and offers "move to Sin categoría". Predefined categories cannot be deleted (hide only).
- Categorization by expense name (normalized key) applied to all existing and future expenses, plus per-expense exceptions. Precedence: exception > name rule > keyword suggestion (never stored) > "Sin categoría". The UI shows which state each expense is in.
- Keyword-based suggestions, visibly marked as unconfirmed, with bulk confirm grouped by name and sorted by total.
- Changing one expense's category asks once: "solo este gasto" or "todos los '<nombre>'" (default: all).
- Expense list: search, filters (category incl. Sin categoría, payer, period), untagged-first ordering, group-by-name tagging view, sort by date and amount, type badges for INCOME and BALANCE entries.
- Insights: ranked bars by category (not only pie), monthly stacked bars with legend toggle and zero-filled months, by-payer view labelled "Pagado por" (who paid, not who consumed), period presets, category filter that narrows the other charts, monthly average per category, top names, biggest expenses, drill-down from chart to filtered list.
- BALANCE (settlement) entries excluded from every total; INCOME (refunds) excluded from spending with a visible count and total.
- Per-expense "excluir de los gráficos" flag for one-offs (the 2,450 EUR case), with the excluded count and amount always visible.
- localStorage persistence keyed by token, with a schema version from day one.

**Should have (differentiators):**
- Rule-by-name + exception + suggestion triple (Tricount has no equivalent; this is the headline differentiator).
- Median next to mean; coverage indicator (share of spend confirmed vs suggested vs none); month-over-month delta per category.
- Use Tricount's own `category` field as the lowest-precedence suggestion source (only if real data shows it is populated).
- Payer view by category and by month.
- Tag-queue ordering by total amount so the biggest untagged names come first.

**Defer (v2+ or explicitly later):**
- Budgets, alerts, goals, net worth, accounts (wrong product).
- Writing to Tricount (breaks the read-only guarantee).
- Syncing tags between devices (needs a backend; user chose browser-only).
- User-editable regex or amount-conditioned rules (name rules are the rule engine).
- AI or LLM categorization (sends private spending data to a third party; keyword table covers the domain).
- Netting refunds against categories (needs a refund-to-expense link the data does not carry; revisit only if real data has material refunds).
- Multi-tricount switching, multi-currency UI, year-over-year comparison, CSV export of insights, recurring-merchant detection, receipts and attachments.
- Automatic outlier detection (a threshold like "3x median" flags rent every month; keep outliers manual).

### Architecture Approach

A three-layer design with one hard rule: `domain/` is a pure leaf (no React, DOM, fetch, localStorage, clock, or chart library). Everything else depends inward on it. The proxy is a minimal, typed, read-only projection, not a pass-through. Its server code lives outside `api/` (Vercel creates one Function per file in `api/`), and the single `api/` entry stays thin. A shared `shared/snapshot` schema (Zod plus type) is the only code imported by both sides, which makes the contract checked at compile time and at runtime.

Browser data flow: parse the pasted link to a token, check the cached snapshot (render immediately if present), fetch `/api/tricount?token=...`, validate with Zod, normalize into a `Ledger` (integer minor units, string-sliced dates, `nameKey`, kind and status), then derive categories and aggregates in memoized selectors. User-authored state is the only persisted data and is written on every mutation via store subscription, not from React effects.

**Major components:**
1. **Proxy function (`api/` entry plus `server/`):** validates method and token, lazy single-flight login, one upstream GET, projection to snapshot, error mapping to stable codes. No CORS headers (same origin).
2. **`shared/snapshot`:** the versioned wire contract (schema 1), shared by proxy and browser.
3. **`domain/` (pure):** `parseToken`, `money` (decimal string to integer cents), `dates` (string slicing), `names` (`nameKey` normalization), `normalize` (snapshot to Ledger), `suggest` (keyword table, prefix token matching), `categorize` (`resolveCategory`, pure reducers), `filter`, `aggregate` (by category, by month stacked, by payer, top names, averages).
4. **`storage/`:** versioned envelope per key, ordered migrations, corrupt-data backup, newer-version guard, injected storage port for tests.
5. **State and data layer:** Zustand store for user data, TanStack Query for the ledger, one `fetchSnapshot` adapter with Zod parsing and typed errors.
6. **Features (UI):** setup and token entry, expenses list and group-by-name tagging, categories management, insights (filters, charts, drill-down). Charts receive finished arrays; no aggregation inside components.
7. **Registration script (`scripts/`, run once locally, never deployed):** generates the app UUID and key, registers once, writes credentials to a git-ignored file before printing, refuses to overwrite existing credentials.

**Key patterns to follow:**
- Derive, don't persist: suggestions, resolved categories and aggregates are computed at read time. Persist only name rules, exceptions and custom categories. Improving the keyword table then improves unconfirmed names for free.
- Stable IDs everywhere: category slugs (predefined) or UUIDs (custom), `nameKey` for rules, entry `uuid` for exceptions. Never label, row index or display text.
- Integer minor units for all money; never `parseFloat`, never sum displayed (rounded) values; percentages via largest-remainder rounding.
- Dates: slice `YYYY-MM-DD` and `YYYY-MM` from the upstream string; never bucket via `new Date()` (timezone and Safari parse risk).
- Sum invariants as tests: `sum(byCategory) === sum(byMonth) === sum(byPayer) === sum(rows)` for any filter; filtering by each category and summing equals the unfiltered total.
- Tolerant parsing: unknown enum values map to `unknown` and are counted, never thrown; one bad entry never blanks the app.
- Anti-patterns to avoid: generic pass-through proxy; `registry-synchronization` for reads; registering inside the request path; session tokens in browser storage, logs or response headers; secrets with `VITE_` prefix; persisting derived data; aggregation inside chart config.

### Critical Pitfalls

1. **Registration and lost device token locks you out.** Since 2026-12-19 an installation UUID can be registered only once, and later logins require the device token from that first registration. Functions cannot write env vars back, so registration must never be in the request path. **Prevention:** register once with a local script that writes the three values to a git-ignored file before printing; store them as Vercel Secret env vars for Production and Preview; keep a copy in a password manager; the runtime has no register code path; missing credentials return a clear 500 (`PROXY_NOT_CONFIGURED`). Recovery is re-registering (new UUID) and replacing the env vars.

2. **Open relay: the proxy becomes an authenticated write-capable gateway.** The Tricount share token is effectively a bearer secret for write access, and the function acts under the couple's identity. **Prevention:** expose exactly one `GET` operation to one hard-coded upstream URL; reject other methods with 405; validate the token with a strict regex and build the upstream URL with `URLSearchParams`; no CORS headers at all (same-origin); reject unknown query params; log status codes only, never URLs with tokens or response bodies. Optional `ALLOWED_TOKENS` env var (see Open Questions).

3. **Upstream UA drift (422) and the redeploy trap.** The app version pinned in the User-Agent expires: 422 "update your app" and 422 "invalid client request" have both already occurred. Env var edits only apply to new deployments. **Prevention:** store the full UA string in one env var (`TRICOUNT_USER_AGENT`) with the current known-good value as code default; map upstream 422 to distinct error codes (`UPSTREAM_CLIENT_OUTDATED` vs `UPSTREAM_CLIENT_REJECTED`) with Spanish copy; keep showing the last good snapshot; document the three-step runbook (copy UA, set env, redeploy); run a bogus-UA drill on a preview deployment.

4. **Rate limit (429) burned by the dev loop, refresh storms, or login-per-request.** Tricount returns 429 without Retry-After after bursts; cumulative buckets with lockouts of 10 minutes to about an hour are reported. **Prevention:** develop UI against a recorded, git-ignored fixture (never live upstream beyond the spike); one upstream login per cold start or about every 6 days (session reuse); CDN or Runtime Cache short TTL on the projected snapshot; frontend fetches only on first load and explicit refresh, with a cooldown, no polling, no retry on 429; show stale data with a "Tricount pidió una pausa" message.

5. **localStorage is not durable, and one blob for everything corrupts tags.** Safari can evict script-writable storage after 7 days of use without interaction (enforcement inconsistent, per reports); clearing site data or a new phone loses everything; quota failures or cache refresh can wipe tags if they share a key; an unversioned schema crashes on startup after a deploy. **Prevention:** separate keys for user data (`eb:user:<token>`, the only irreplaceable record) and the disposable snapshot (`eb:snap:<token>`); versioned envelope with migrations and try/catch; back up corrupt raw strings instead of resetting silently; catch quota errors and drop the cache, never the tags; request `navigator.storage.persist()`; provide a small tag backup/restore (tags only, not expenses). Canonicalize the token before using it in any key.

Also important (not top five, but must be in the plan): money and date math (`"-507"`, `"-395.00"`, `"15.5"` as integer cents; `Invalid Date` on iOS Safari); BALANCE and INCOME counted as spending (totals disagree with Tricount); payload size against the 4.5 MB Vercel response cap (project the raw entries; never forward the raw body); categories stored by name instead of ID (rename and delete orphan everything); Intl formatting differences between es-ES and es-AR.

## Implications for Roadmap

Recommended structure: **4 phases**, consistent with coarse granularity (2-4 phases) and matching the dependency order from the architecture research. Phase 1 is the riskiest and must settle the upstream unknowns before anything else is built on assumptions.

### Phase 1: Upstream access, proxy and spike

**Rationale:** Everything else depends on the real payload, the auth behavior and the deployment shape. Several claims are still unverified against real data (entry count, pagination, status and type values, timestamp timezone, payload size, deployed Function packaging). Building UI first would mean building on guesses, and the rate limit cannot be spent on exploration later.

**Delivers:**
- One-time registration script (local, writes credentials file, never deployed).
- `api/tricount` read-only proxy: method and token validation, lazy single-flight login with device token, one registry GET, projection to `TricountSnapshotV1`, error contract (400, 404, 405, 422 mapped, 502, 503, 500 misconfigured).
- Session caching: module memory, then optional Runtime Cache (wrapped in try/catch, namespaced key), then re-login; retry once on 401/403.
- Deployed to Vercel with EU region set, env vars as Sensitive, Preview and Production values.
- Redacted real-data fixture (git-ignored) captured from the deployed function, plus measured counts and value tallies.
- Runbook for UA drift and device-token recovery.

**Addresses (features):** the data foundation for every table-stakes feature; `type_transaction` and `status` tallies that decide the INCOME and BALANCE rules.

**Avoids (pitfalls):** registration in the request path (1); open relay (2); UA drift without a runbook (3); login-per-request and 429 loops (4); payload-size surprises and field leakage (6); secret leakage into bundles or git (18); Vercel defaults (region, preview auth) (20).

**Exit checks:** lock-down curls (wrong method, extra params, non-allowlisted token, path injection) fail without reaching upstream; login after a cold start works from env credentials only; `dist/` contains no token, UUID or key; entry count matches Tricount's own count; response size measured.

### Phase 2: Domain core, storage and expenses list

**Rationale:** Pure domain modules and the storage layer can be built in parallel against the Phase 1 fixture. The expenses list is the first usable screen and validates normalization end to end. Storage versioning must exist from the first release because the tag model will change.

**Delivers:**
- App shell in Spanish, token entry with canonicalization, active-token state.
- `shared/snapshot` schema; `fetchSnapshot` adapter with Zod and typed errors.
- `domain/money`, `domain/dates`, `domain/names` (NFKC/NFD, `toLocaleLowerCase('es')`, emoji and zero-width stripping, whitespace collapse), `domain/normalize` (Snapshot to Ledger with kind, status, sign convention, diagnostics counts).
- `storage/` envelope, migrations (v1), separate keys, quota and corruption handling, storage port.
- Expenses tab: list, search, sort, type badges for INCOME and BALANCE, excluded-count line, last-updated and error banners, snapshot-first rendering.
- Shared `format` module (one `Intl` formatter for numbers, dates, percentages).

**Uses (stack):** Zustand persist, TanStack Query, Zod, Tailwind and shadcn list components, Vitest with table-driven money, date and normalizer tests.

**Implements (architecture):** `domain/` leaf, `storage/` boundary, state layer, expenses feature.

**Avoids (pitfalls):** totals wrong from BALANCE and INCOME (7); money and date errors (8, 9); fragile parsing against upstream schema drift (14); localStorage durability (13); token parsing and case (17); memory and render cost on large lists (21); unsafe rendering of upstream text (no `dangerouslySetInnerHTML`).

**Exit checks:** app total (NORMAL, included statuses) equals Tricount's displayed total to the cent; kill the network and the app still opens with the snapshot; corrupt and old-version storage does not crash the app; two-tab writes do not clobber each other.

### Phase 3: Categorization

**Rationale:** Categorization is the core user value and the most subtle logic (precedence, rename and delete semantics, suggestions). It depends on the stable-ID category model and on `nameKey`, both of which come from Phase 2. Pure reducers and the precedence function must be built and tested before UI, because Phase 4 reads them through the same `resolveCategory` path.

**Delivers:**
- Category model: 10 predefined (stable slug IDs, labels in code), custom categories with UUID IDs, uniqueness check case and accent insensitive.
- `resolveCategory` with source (`override`, `rule`, `suggestion`, `none`) and table-driven precedence tests.
- Name rules keyed by `nameKey` (Map or prefixed keys), per-expense exceptions keyed by entry UUID, "solo este / todos" prompt, exception counts shown on rules, "volver a la regla" action.
- Keyword suggestion table (data, ordered, prefix-token matching, not substring), seeded from the artifact (Merca, Nafta, Ametller and others).
- Bulk confirm grouped by name, sorted by total; group-by-name tagging view as the main surface; untagged-first default.
- Category management: rename (ID-based, free), delete with impact dialog (names and expenses counts, move to Sin categoría), hide for predefined.
- Versioned `normalizerVersion` stored with rules; orphan-safe lookups (dangling ID resolves to "Sin categoría").

**Uses (stack):** shadcn combobox, dialog, table and badge; Zustand store with pure reducers.

**Implements (architecture):** `categorize` domain module, categories feature.

**Avoids (pitfalls):** categories stored by name (10); ambiguous precedence and rule-overwrites-exceptions (11); normalization too weak or too strong (12); suggestions silently persisted; unconfirmed suggestions looking like confirmed tags (UX).

**Exit checks:** rename, delete-with-reassign, delete-with-none and duplicate-name cases keep totals reconciled; a future expense with a tagged name inherits its category on the next fetch; table-driven precedence test passes including rule change with existing exceptions.

### Phase 4: Insights and hardening

**Rationale:** Insights consume the resolved category stream and the shared filter state. They are standard patterns but carry the most chart-correctness and locale risk, so they come last, and the Spanish locale decision must be made before this phase starts.

**Delivers:**
- `domain/filter` and `domain/aggregate`: by category (ranked bars with share and count), monthly stacked by category with zero-filled month range, by payer ("Pagado por"), top names, biggest expenses (unfiltered by exclusion, with badge), monthly average and median excluding the current partial month, category filter narrowing other charts.
- Period presets (este mes, mes pasado, últimos 3/6/12 meses, este año, todo, rango).
- Per-expense "excluir de los gráficos" flag; legend toggle on monthly chart.
- Drill-down: chart click sets shared filters and opens the filtered expenses list.
- Chart adapter in `ui/`, colors by stored category color (not array index), capped series with "Otras categorías", data-table alternative for accessibility, dark mode via CSS variables.
- Hardening: bundle scan for secrets, UA break drill, lock-down checklist re-run, "looks done" checklist from the pitfalls research.

**Uses (stack):** Recharts 3 with `react-is` pinned, shadcn chart wrapper.

**Implements (architecture):** aggregation pipeline (pure, invariant-tested), insights feature.

**Avoids (pitfalls):** misleading charts (empty months, partial months, outliers, palette overload) (15); "who paid" misread as consumption (16); locale mismatches between chart and table (15, 24).

**Exit checks:** invariant sums hold for every filter; a filtered empty month renders as zero; one 2,450 EUR outlier does not flatten the chart after exclusion; 4-digit and 5-digit euro amounts format consistently with the table; dark mode and keyboard access work.

### Phase Ordering Rationale

- Proxy and spike first: the real payload and auth behavior are the largest unknowns, and rate-limit budget is only safe to spend once. Everything else can then run against a fixture.
- Domain and storage before categorization: the keystone `resolveCategory` and the stable-ID model are shared by categories, suggestions and insights; retrofitting IDs onto a label-keyed store is a migration.
- Categorization before insights: insights read resolved categories, and suggestions count in totals until confirmed. Insights without tagging is still useful (suggestions plus coverage), so Phase 4 can start in parallel on aggregation tests once Phase 3's types exist.
- Parallelism available: `domain/money`, `domain/dates`, `domain/names`, `storage/` and the aggregate invariant tests can run in parallel with the proxy work using the fixture.

### Research Flags

Phases likely needing deeper research or hands-on validation during planning:
- **Phase 1:** needs a live spike, not desk research. Settle: whether an un-synced registry GET returns all entries (no truncation via pagination); entry count versus Tricount app; distinct `type_transaction` and `status` values, and whether deleted entries appear; timestamp timezone (compare near-midnight entries with the app); payload size against the 4.5 MB cap; whether `category` and `category_custom` are populated; whether Vercel egress in the chosen region reaches the API; real token format and share-link variants; Vite plus root `api/` function coexistence and ESM relative imports on first deploy; cold-start login latency.
- **Phase 4 (locale only):** the es-ES versus es-AR decision changes number grouping and currency display. Decide before building formatters, not during the chart work.

Phases with standard, well-documented patterns (skip the research step):
- **Phase 2:** versioned localStorage, Zod boundary validation, `Intl` formatting, string-sliced dates are all established patterns. Normalizer edge cases are covered by tests with real names from the artifact export.
- **Phase 3:** stable-ID category modeling and rule-plus-exception precedence are well understood from Monarch and Copilot patterns; the keyword table is a data task, not research.
- **Phase 4:** Recharts stacked and bar charts and shadcn theming are standard. Aggregation invariants make correctness testable without hand-computed numbers.

## Conflicts Between Research Files

Where the four research files disagree, the resolution below is the recommended default. Items marked (user) are also listed under Open Questions.

| Topic | Conflict | Recommended resolution |
|-------|----------|------------------------|
| Proxy route shape | ARCHITECTURE uses a path parameter (`/api/tricount/[token]`); STACK and PITFALLS use a query parameter (`/api/tricount?token=`) | Use `GET /api/tricount?token=`. It avoids catch-all rewrite concerns and keeps the token out of path logs. Either works; pick one in Phase 1. |
| Session caching | ARCHITECTURE: module memory only, Runtime Cache rejected. STACK: memory plus Runtime Cache. PITFALLS: memory, then Runtime Cache, then login | Use the layered approach (memory, then Runtime Cache optional and wrapped in try/catch, then re-login). The live probe shows re-login is cheap and safe, so the cache is only an optimization. |
| Env vars | ARCHITECTURE and PITFALLS require the public key (`TRICOUNT_PUBLIC_KEY`) at runtime, and say re-login must repeat the same key. STACK says only app UUID and device token are needed | Follow STACK (live-verified: re-login works without the key; the key is only used at registration). Do not store the private key anywhere. |
| Session invalidation | ARCHITECTURE and PITFALLS list it as an open risk | Resolved by STACK's live probe: re-login does not invalidate earlier session tokens. Concurrent instances are safe. |
| PKCS1 vs SPKI | PITFALLS flags PKCS1 acceptance as unverified | Resolved by STACK: PKCS1 PEM registration was accepted. |
| Token validation regex | STACK: `^t[A-Za-z0-9]{6,64}$`. PITFALLS: `^t[A-Za-z0-9]+$`. ARCHITECTURE: tune after seeing a real token | Start with the STACK regex and confirm against the real link in Phase 1. Never change the token's case. |
| Response cache headers | STACK: `public, s-maxage=60, stale-while-revalidate=300`. ARCHITECTURE: `private, max-age=30` (no shared CDN caching of expenses). PITFALLS: Runtime Cache TTL 5 to 15 minutes on the normalized result | Use ARCHITECTURE's `private` header: this is private spending data and two users do not need CDN caching. Keep a short-TTL server-side snapshot cache for rate-limit protection. |
| What the proxy keeps | STACK: filter the proxy output to NORMAL plus ACTIVE rows. ARCHITECTURE and FEATURES: keep all entries with a kind, so the UI can show INCOME and BALANCE badges and counts | Keep all entries in the projection (with `typeTransaction` and `status`) and filter in `domain/normalize`. This preserves the visible excluded-count requirement. |
| Optional allowlist | STACK: optional `ALLOWED_TOKENS`. PITFALLS: required. ARCHITECTURE: optional, off by default. PROJECT.md: "paste the link" | Open question for the user (see below). Default recommendation: allowlist of one token, because it stops strangers using the couple's identity as a relay. |
| Tags export and import timing | FEATURES: v1.x (after validation). PITFALLS: P3 and recommended early because of iOS storage eviction | Open question for the user. Recommended: at least a minimal tag backup in v1, since tags are the only irreplaceable data. This is backup of tags only, not expense export. |
| Phase boundaries | PITFALLS and ARCHITECTURE use slightly different phase cut lines | Use the 4-phase plan above; it follows the ARCHITECTURE build order and the PITFALLS phase mapping. |

## Open Questions for the User

1. **INCOME (refunds) handling:** exclude from spending with a visible count and total (recommended for v1), or net refunds against spending in the month they arrive? Decide after counting INCOME entries in the real data during Phase 1.
2. **Tags export and import in v1:** include a minimal tag backup and restore in v1 (recommended, because storage can be evicted or a device lost), or defer to v1.x? This is about tags only; the user's objection to manual JSON export concerned Tricount expense data.
3. **Locale: es-ES or es-AR?** The vocabulary ("Merca", "Nafta") suggests Rioplatense Spanish, while "Ametller" and EUR suggest Spain. This changes number grouping (es-ES does not group four-digit numbers) and currency display. Needed before Phase 4.
4. **Allowlist meaning:** should the proxy accept any tricount link, or only an allowlisted token? With an allowlist, pasting a different link requires updating an env var and redeploying (the trade-off the research recommends for a one-tricount app). Without it, any holder of a link can use the couple's identity and rate budget.
5. **Caching visibility:** confirm that expense data should not be cached at the CDN (recommended, `private` header), accepting that each page load reaches the function.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Versions verified against the npm registry today; Vercel platform facts from official docs; auth flow verified live. Medium on a few Vercel plus Vite integration details (`vercel dev` behavior, function packaging) to verify at first deploy. |
| Features | MEDIUM-HIGH | Product patterns are consistent across Monarch, Copilot, Splitwise and Tricount's own help. Tricount entry semantics (INCOME, BALANCE, status values) come from an unofficial reverse-engineered source and must be verified against real data. |
| Architecture | MEDIUM | Vercel facts are HIGH. Upstream behavior is MEDIUM: the GET-without-sync read path and wrapper-key handling come from client source; the live probe confirmed auth but not the registry payload. |
| Pitfalls | MEDIUM | Upstream failure modes (422, 429, registration once-only) are documented by the upstream project and corroborated by issues. Storage eviction (Safari) is documented by WebKit but enforcement is reported as inconsistent. Terms of service: no explicit automation clause found, but interference and suspension clauses exist. |

**Overall confidence:** MEDIUM-HIGH. Sound on what to build and how to protect it. Lower on the exact shape of the real data, which Phase 1 must measure before the Phase 2 and 3 logic is treated as final.

### Gaps to Address

- **Real data shape:** entry count, `type_transaction` and `status` distribution, presence of deleted entries, `category` population, foreign-currency entries, payer shape (`membership_uuid_owner` versus nested form), allocation shape. Handle: Phase 1 captures a redacted fixture and tallies; the normalizer handles both nested and flat forms defensively.
- **Pagination:** whether the registry's `all_registry_entry` is truncated for large tricounts. Handle: compare the entry count with the Tricount app's count during the Phase 1 spike; follow any pagination link server-side if one exists.
- **Timestamp timezone:** whether upstream dates are UTC or local. Handle: compare three or four near-midnight entries with the app; default to using the string as-is (matches what Tricount shows).
- **Payload size:** projected size for about 900 entries is estimated, not measured. Handle: measure in Phase 1 against the 4.5 MB cap; the projection keeps only needed fields.
- **Device-token lifetime:** no upstream document states an expiry. Handle: surface a distinct Spanish error when re-login fails with 400, 401 or 403, and keep the runbook (re-register, replace two Secrets, redeploy).
- **Rate-limit thresholds:** the 429 behavior is observed, not documented. Handle: do not provoke it; cache aggressively; fixture-driven UI development; cooldown on refresh.
- **Upstream UA drift:** the current UA is known-good as of research date but expected to break again. Handle: env var, runbook, bogus-UA drill, watch the upstream repository's daily API check.
- **Vite and `vercel dev` coexistence:** not run in research. Handle: verify the first deploy lists `api/tricount` among Functions; fallback is a Vite dev server proxy to a locally run function.
- **Runtime Cache local behavior:** local behavior of `getCache` under `vercel dev` is untested. Handle: wrap in try/catch; the function must work without it.
- **Keyword dictionary content:** the seed list is derived from the artifact; coverage of real names is unknown. Handle: Phase 3 uses the real distinct-name list from the fixture to tune the table.
- **Tricount terms and unofficial-client risk:** the personal, low-volume, read-only use case is the reasonable reading of the terms, but the API can be blocked or change without notice. Handle: keep the app personal (no sharing or publishing the proxy), keep the local snapshot usable when upstream is down, and keep tags backed up.

## Sources

### Primary (HIGH confidence)
- Live probe of the Tricount API, 2026-12-29: registration with a PKCS1 public key, device-token re-login, session validity across logins, 403 and 422 behavior, empty-registry response, preflight CORS headers (from the STACK research).
- Vercel documentation: Node.js runtime (`api/` one-function-per-file, Web fetch handler, TypeScript), functions limits (4.5 MB response cap, Hobby limits, default region), environment variables (Secret type, 64 KB combined limit), Runtime Cache (regional, ephemeral, 2 MB item limit, shared across team projects on Hobby), Vite on Vercel.
- npm registry metadata for all package versions and peer dependencies, read 2026-12-29.
- Project context: `/Users/franco.colman/Workspace/expenses-bridge/.planning/PROJECT.md` (requirements, constraints, key decisions, out-of-scope list).

### Secondary (MEDIUM confidence)
- Unofficial Tricount API reference `API.md` and the `tricount-api` client source (`src/tricount/client.py`), https://github.com/elrandar/tricount-api: endpoints, entry types (NORMAL, INCOME, BALANCE), status enum (ACTIVE, INACTIVE, SETTLED), amount format as decimal strings, envelope shape. Reverse-engineered; not verified against the real tricount yet.
- Upstream troubleshooting and issues (https://github.com/elrandar/tricount-api/blob/main/docs/troubleshooting.md and issues #2, #7, #10): 400 UUID reuse, 422 variants, 429 behavior. Observations, not policy.
- Tricount Insights and category help pages and blog posts (https://help.tricount.com/articles/tricount-spending-insights, https://blog.tricount.com/en/better-understand-your-spendings): current Insights scope is one pie chart; older posts mention category filters.
- Reference product docs (Monarch, Copilot, YNAB, Splitwise App Store listing): categorization rules, bulk edit, category deletion conventions (no firm standard found for deletion).
- WebKit ITP documentation (https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/): 7-day script-writable storage cap for Safari.
- Recharts 3 migration guide (https://github.com/recharts/recharts/wiki/3.0-migration-guide), TypeScript 7 announcement (2026-07-08).
- Local Node 24 `Intl` and `Date` experiments (from PITFALLS research): es-ES digit grouping, es-AR EUR display, NBSP in percent output, `trim()` vs zero-width characters, local-time parse of the upstream date shape.

### Tertiary (LOW confidence, needs validation)
- Category deletion behavior in YNAB and Monarch (no official documentation found; the recommended behavior is a design choice, not a convention).
- Splitwise Pro chart detail (App Store text and user reviews only).
- Vercel rate-limit rule availability on Hobby (secondary summary; verify in the dashboard).
- Tricount terms of service (read via page summary; no explicit automation clause found, but interference, commercial use and suspension clauses exist).

---
*Research completed: 2026-12-29*
*Ready for roadmap: yes (pending the five open questions above, of which Q1 and Q3 can be resolved during planning)*
