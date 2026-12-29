# Architecture Research

**Domain:** Small two-user expense-insights SPA + thin read-only serverless proxy to an unofficial upstream API (Tricount / bunq)
**Researched:** 2026-12-29
**Confidence:** MEDIUM overall. Vercel platform facts are HIGH (official docs, fetched today). Upstream Tricount behavior is MEDIUM: it comes from `API.md` and the `elrandar/tricount-api` client source, and none of it was exercised against the live API (no credentials exist yet). Items that need a live check are listed under "Validate in the first spike".

> Stack assumption used for file layout and snippets: Vite + React + TypeScript SPA and Vercel Node functions in `api/`. If STACK.md picks a different UI framework, only the `src/features`, `src/ui` and store wiring change. `src/domain`, `shared/`, `server/` and `api/` are framework-independent.

---

## Standard Architecture

### System Overview

```
 BROWSER (Spanish UI, no secrets)                                     VERCEL (same project, same origin)
┌──────────────────────────────────────────────────────────┐        ┌───────────────────────────────────┐
│  UI layer        Setup/token form | Expenses tab | Insights tab │ │  api/tricount/[token].ts  (GET only)  │
│                        │ reads selectors / dispatches actions   │ │     validate token → getSession()     │
├────────────────────────┼───────────────────────────────────────┤ │     → GET upstream registry           │
│  State layer      userData store   ledger query/cache           │ │     → project (allowlist) → JSON      │
│                     │  ▲                │  ▲                    │ ├───────────────────────────────────┤
├─────────────────────┼──┼────────────────┼──┼────────────────────┤ │  server/ (not routed)                 │
│  DOMAIN (pure TS, no DOM/fetch/storage/React)                   │ │   session.ts  login + in-memory cache │
│   parseToken · normalize · nameKey · suggest · resolveCategory  │ │   upstream.ts GET /registry (1 call)  │
│   filter · aggregate (byCategory/byMonth/byPayer/top…)          │ │   project.ts  raw → Snapshot DTO      │
├─────────────────────┼──┼────────────────┼──┼────────────────────┤ │   config.ts   env parsing             │
│  Adapters         storage/ (localStorage + migrations)          │ ├───────────────────────────────────┤
│                   data/ (fetchSnapshot + zod validation)        │ │  env: APP_ID, PUBLIC_KEY, DEVICE_TOKEN│
└──────────────┬──────────────────────────────────┬──────────────┘ │       USER_AGENT (override)           │
               │ localStorage                      │ fetch /api/…   └──────────────┬────────────────────┘
        eb:* keys (per token)                      └───────────────────────────────┤
                                                                                   ▼
        shared/snapshot.ts  (DTO type + zod schema, imported by BOTH sides)   api.tricount.bunq.com
                                                                              (no CORS, Android UA, 7-day session)
```

One-time, out-of-band: `scripts/register-installation.ts` (run on the developer's machine) creates the installation and prints the three env vars. It is never deployed.

### Component Responsibilities

| # | Component | Owns | Does NOT own | Talks to |
|---|-----------|------|--------------|----------|
| 1 | `domain/parseToken` | Extract `t…` token from link or bare string | Any fetching | UI setup form |
| 2 | Proxy (`api/` + `server/`) | Upstream auth, UA header, one read call, field allowlist, error mapping | Normalization semantics, categories, any user data | Upstream; browser (same origin) |
| 3 | `shared/snapshot.ts` | The wire contract (`TricountSnapshotV1`) | Logic | Proxy (produces), `data/` (validates) |
| 4 | `domain/normalize` | Snapshot → `Ledger` (integer minor units, naive dates, payer resolution, kind/status filtering, `nameKey`) | Network, storage | `data/`, `domain/categorize` |
| 5 | `domain/categorize` | `nameKey`, keyword suggester, `resolveCategory`, pure reducers on `UserData` (assign, override, create/rename/delete category, confirm suggestions) | Persistence, React | store, `domain/aggregate` |
| 6 | `storage/` | Versioned envelope, migrations, validation, quota/corruption handling, per-token keys | Business rules | store only |
| 7 | State layer | In-memory `UserData` (hydrated from storage, persisted on change), ledger fetch/refresh/cache | Computation (delegates to domain) | `storage/`, `data/`, UI |
| 8 | Expenses tab | List, search, filter, per-row and per-name tagging UI, suggestion bulk-confirm | Aggregation math | State, `domain/*` |
| 9 | Insights tab | Filter controls, chart rendering | Aggregation math (consumes arrays from `domain/aggregate`) | State, `domain/*` |

The boundary that matters most: **`domain/` imports nothing from React, the DOM, `fetch`, `localStorage`, `Date.now()` or the chart library.** Everything else depends inward on it.

---

## Recommended Project Structure

```
api/
  tricount/[token].ts        # ~30 lines: parse path, call server/, map errors, set headers
server/                      # NOT under api/ (Vercel docs: keep shared modules outside api/)
  config.ts                  # reads + validates env once; throws a clear error if missing
  session.ts                 # login(), getSession(), invalidate(); single-flight; in-memory cache
  upstream.ts                # fetchRegistry(token): the ONE upstream data call + 401 retry-once
  project.ts                 # raw registry → TricountSnapshotV1 (allowlist; unwraps envelopes)
shared/
  snapshot.ts                # TricountSnapshotV1 type + zod schema (source of truth for the contract)
scripts/
  register-installation.ts   # one-time; writes creds file BEFORE printing; refuses to overwrite
  capture-fixture.ts         # dev-only: runs server/ code locally, saves redacted raw + snapshot JSON
src/
  domain/                    # PURE. 100% unit-tested. No imports from outside domain/ and shared/
    token.ts                 # parseTricountInput
    money.ts                 # parseDecimalToMinor(str, decimals), formatMinor
    normalize.ts             # normalizeSnapshot → Ledger
    names.ts                 # toNameKey
    suggest.ts               # SUGGESTION_RULES table + suggestCategory(nameKey)
    categories.ts            # PREDEFINED_CATEGORIES (ids are stable slugs)
    categorize.ts            # resolveCategory, categorizeAll, reducers (pure UserData → UserData)
    filter.ts                # filterExpenses(list, {from,to,categoryIds,payerIds,search})
    aggregate.ts             # sumByCategory, sumByMonth(stackedBy category), sumByPayer, topNames, monthlyAverage
    types.ts                 # Ledger, Expense, Member, UserData, Category, Resolved
  storage/
    envelope.ts              # {v, data} read/write, backup-on-corrupt, newer-version guard
    migrations.ts            # ordered pure fns v(n)→v(n+1)
    userData.ts              # load/save UserData per token; StoragePort injected
    appState.ts              # which token is active
    snapshotCache.ts         # disposable last-snapshot cache
  data/
    fetchSnapshot.ts         # fetch('/api/tricount/'+token) → zod parse → typed errors
  state/                     # store + selectors (framework-specific)
  features/{setup,expenses,insights,categories}/
  ui/                        # shared presentational components, chart wrappers
tests/
  fixtures/                  # registry.raw.redacted.json, snapshot.v1.json, userdata.v1.json
```

### Structure Rationale

- **`server/` outside `api/`:** Vercel creates one function per source file in `api/`; its docs explicitly say to keep shared utilities and route modules outside `api/` and import them from the entry point. One file in `api/` means one function and one warm instance pool, which is exactly what you want for the in-memory session cache.
- **`shared/snapshot.ts`:** the only code imported by both server and browser. It makes the proxy contract a compile-time and runtime-checked thing instead of a convention.
- **`domain/` as a leaf:** pure input→output functions make unit tests trivial (no mocks, no jsdom) and let the planner build and test them in parallel with the proxy and the UI.
- **`storage/` separate from `state/`:** versioning/migrations are the part that bites months later; isolating them with an injected `StoragePort` keeps them testable with an in-memory fake.

---

## Architectural Patterns

### Pattern 1: Minimal, typed, read-only proxy (not pass-through)

**What:** One route, `GET /api/tricount/:token`. Server side it performs exactly one upstream data call, `GET /v1/user/{userId}/registry?public_identifier_token=<token>`, and returns a projected snapshot. No other upstream path is reachable; nothing from the client is forwarded except the validated token, which is passed as a URL-encoded query value to a fixed host and path.

**Why GET /registry and not `POST registry-synchronization`:** the `elrandar` client's `get_tricount` reads with plain `GET /registry?public_identifier_token=…` and does not sync first (library source; its docstring says the read is read-only and `membership_uuid_active` is only filled for tricounts you joined). The sync endpoint *joins* the tricount to the proxy's account, and per `API.md` a joined client can then edit/delete any transaction. Staying on GET means the proxy has no write-capable code path at all, and no side effects on the couple's real tricount. MEDIUM confidence until the spike confirms an un-synced read returns full `all_registry_entry` data.

**When to use:** always here. A generic pass-through (`/api/upstream/*`) would make the deployed function an open, authenticated relay including the write endpoints (create/edit/delete transactions, delete tricount).

**Trade-offs:** a new field needed from upstream requires a one-line allowlist change and a redeploy. At two users that is a feature.

**Response shape (the contract, `shared/snapshot.ts`):**
```typescript
export interface TricountSnapshotV1 {
  schema: 1;
  fetchedAt: string;                       // ISO, set by proxy
  registry: { id: number; uuid: string; token: string; title: string;
              currency: string; status: string };
  members: { uuid: string; name: string; status: string }[];   // name = alias.display_name ONLY
  entries: {
    uuid: string; date: string;            // raw "YYYY-MM-DD HH:MM:SS.ffffff", untouched
    description: string;
    typeTransaction: string;               // NORMAL | INCOME | BALANCE (kept as string; unknown values survive)
    status: string;                        // ACTIVE | INACTIVE | SETTLED | …
    amount: { value: string; currency: string };
    amountLocal: { value: string; currency: string } | null;
    ownerUuid: string;                     // membership_uuid_owner, else first value of membership_owned
    allocations: { memberUuid: string; amount: { value: string; currency: string };
                   type: string; shareRatio: number | null }[];
    category: string | null; categoryCustom: string | null;
  }[];
}
```
Deliberately dropped: attachments and gallery URLs, `alias.pointer` (can be EMAIL/PHONE_NUMBER = PII), internal numeric membership/user ids, settings, `membership_uuid_active`. Amounts stay as **decimal strings**; the proxy does no arithmetic.

**Error contract** (HTTP status + `{ error: { code } }`, mapped to Spanish copy in the client):

| Condition | Status | `code` |
|-----------|--------|--------|
| Method not GET | 405 | `METHOD_NOT_ALLOWED` |
| Token fails `^t[A-Za-z0-9]{6,64}$` (tune after seeing a real one) | 400 | `INVALID_TOKEN` |
| Upstream OK but no `Registry` item | 404 | `NOT_FOUND` |
| Upstream 422 ("please update your app") | 502 | `UPSTREAM_CLIENT_OUTDATED` (client shows "avisá al administrador"; fix = change `TRICOUNT_USER_AGENT` env, redeploy/redeploy-with-env, no code change) |
| Upstream 401/403 after one re-login | 502 | `UPSTREAM_AUTH` |
| Network error / 5xx | 503 | `UPSTREAM_UNAVAILABLE` |
| Missing env vars | 500 | `PROXY_MISCONFIGURED` (message to server logs only) |

Headers: `Content-Type: application/json`, `Cache-Control: private, max-age=30` (no shared CDN caching of someone's expenses; the client owns freshness). No CORS headers: frontend and function share an origin, which is the whole reason this design works.

### Pattern 2: Session handling without a database

**What:** Upstream session tokens live only in module-level memory of the function instance, with lazy login, single-flight, and retry-once on auth failure. Nothing is persisted anywhere.

```typescript
// server/session.ts (sketch)
type Session = { token: string; userId: number; expiresAt: number };
let cached: Session | null = null;
let inflight: Promise<Session> | null = null;

export async function getSession(force = false): Promise<Session> {
  if (!force && cached && cached.expiresAt - Date.now() > 10 * 60_000) return cached;
  inflight ??= login().finally(() => { inflight = null; });   // single-flight: Fluid compute runs concurrent requests per instance
  return (cached = await inflight);
}

async function login(): Promise<Session> {
  const { appId, publicKeyPem, deviceToken, userAgent } = config();
  const res = await fetch(`${BASE}/v1/session-registry-installation`, {
    method: 'POST',
    headers: {
      'User-Agent': userAgent, 'app-id': appId,
      'X-Bunq-Client-Request-Id': crypto.randomUUID(),
      'X-Bunq-Client-Authentication': deviceToken,   // DEVICE token. Sending a session token here → 403 "Superfluous authentication"
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ app_installation_uuid: appId, client_public_key: publicKeyPem, device_description: 'Android' }),
  });
  // envelope: { Response: [ {Token:{…}}, {UserPerson:{…}}, … ] } → merge single-key objects into one map; DON'T rely on order
  …
  return { token, userId, expiresAt: Date.now() + (timeoutSeconds ?? 604800) * 1000 };
}
```

`upstream.ts`: call with `getSession()`; on 401/403 do `getSession(true)` and retry **once**; never loop.

**Why this and not a store:** re-login with the device token needs no request signature and no private key (per `API.md`), so a login is one cheap POST. Worst case (cold start, instance recycled) costs one extra POST per cold start; at two users that is a handful per day. KV/Edge Config/Blob would add a service, a failure mode and a credential, to save milliseconds. Vercel's Runtime Cache is regional and ephemeral and also unnecessary. Treat the in-memory cache purely as an optimization that may vanish at any time (MEDIUM: Vercel does not document module-level variable lifetime as a guarantee; third-party sources agree warm instances reuse it).

**Do not:** write the session token back into env vars, log tokens, or log in at module load (a missing/invalid env would then crash every request including unrelated ones, and cold-start cost lands on a user-visible path anyway; lazy is simpler).

**Open risk (validate in spike):** whether a device-token login invalidates previously issued session tokens. If it does, two concurrent instances can ping-pong each other's sessions. Retry-once-then-502 limits the damage; at two users it is unlikely to matter. If it does matter, the fix is to pin `maxInstances`/accept occasional 502 with client auto-retry, not to add a database.

**Env vars (all server-only, never prefixed `VITE_`/`NEXT_PUBLIC_`, which would inline them into the browser bundle):**

| Var | Source | Notes |
|-----|--------|-------|
| `TRICOUNT_APP_ID` | script output | UUID sent as `app-id` and `app_installation_uuid` |
| `TRICOUNT_PUBLIC_KEY_B64` | script output | base64 of the PEM; avoids multi-line env quirks. The re-login body must repeat the same `client_public_key` (the server requires it unique per installation) |
| `TRICOUNT_DEVICE_TOKEN` | script output | the only long-lived secret. Mark Sensitive in Vercel |
| `TRICOUNT_USER_AGENT` | optional | defaults to the constant in code (`…:RELEASE:14.10.1:500004160:ANDROID:13:C` per API.md); override to fix a 422 without a code change |
| `TRICOUNT_ALLOWED_TOKENS` | optional hardening | comma list; when set, any other token → 404. Cheap way to stop strangers using your credentials as a relay. Off by default so "paste a new link" works |

Total size is far below Vercel's 64 KB combined env limit (HIGH, official limits page). The RSA **private key is not needed at runtime** (no request signing) and should not be stored at all; the script can discard it after registering.

### Pattern 3: One-time registration script

**What:** `scripts/register-installation.ts` (Node built-ins only): `crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'pkcs1', format: 'pem' } })`, `crypto.randomUUID()`, POST registration (no `X-Bunq-Client-Authentication`), merge the single-key envelope items, extract `TokenDevice.token`.

**Rules:** (1) Registration is single-use per UUID since 2026-12-19, so **write the result to a gitignored file (e.g. `.tricount-creds.env`) before printing anything else**, and refuse to run if that file already exists. (2) Print ready-to-paste `vercel env add NAME production` lines. (3) Register a **separate** installation for local dev (`--out .tricount-creds.dev.env`) so dev and prod never share a device token; this sidesteps the session-invalidation uncertainty above. (4) If the device token is lost, the only recovery is to register again, which is fine.

### Pattern 4: Normalize at the edge of the domain, in one pure function

**What:** `normalizeSnapshot(snapshot) → Ledger` is the only place that knows upstream conventions (negative expenses, decimal strings, naive timestamps, owner resolution). Everything downstream sees clean `Expense` objects.

**Mapping (RegistryEntry / Allocation → `Expense`):**

| Source field (after proxy projection) | `Expense` field | Rule |
|---|---|---|
| `uuid` | `id` | Stable across refreshes; the key for per-expense exceptions. (Numeric `id` is not carried.) |
| `date` `"YYYY-MM-DD HH:MM:SS.ffffff"` | `date: "YYYY-MM-DD"`, `month: "YYYY-MM"` | **String slicing, never `new Date()`.** Timezone of upstream timestamps is undocumented; parsing through `Date` can shift late-night expenses across a month boundary. Keep time-of-day only if a UI needs it |
| `description` | `name` (trimmed), `nameKey` | `nameKey = NFD → strip combining marks → lowercase → collapse whitespace → trim`. Rules are keyed on `nameKey`; UI displays `name` |
| `typeTransaction` | `kind: 'expense'\|'income'\|'transfer'` | `NORMAL`→expense, `INCOME`→income, `BALANCE`→transfer (settlements). Unknown → skipped and counted in `ledger.diagnostics` |
| `status` | filter | Keep `ACTIVE`. Drop `INACTIVE`. `SETTLED` exists in the client's enum but its meaning is unverified: default to **include** and show the count in diagnostics until checked against real data |
| `amount.value` (string, negative for expense) | `amountMinor: number` | Parse the decimal string by hand into integer minor units using currency decimals (EUR=2); never `parseFloat`. Sign convention: **positive = money spent**; expense → `+abs`, income → `−abs`, transfer → 0 and excluded |
| `amount.currency` | `currency` | `amount` is already in the tricount currency; `amountLocal` (original currency) is carried as optional `original` for display only |
| `ownerUuid` | `payerId` | Payer = who owns/paid the entry. Name resolved via `ledger.members` |
| `allocations[]` | `splits?: {memberId, amountMinor}[]` | Carried, not consumed in v1 (user chose "who paid"). Keep stored amounts as-is: odd-cent splits are exact in upstream and recomputing them from ratios creates penny drift |
| `category` / `categoryCustom` | `tricountCategory?` | Ignore `UNCATEGORIZED`/`OTHER`-without-custom. Carried as an optional suggestion signal (the couple may already have tagged inside Tricount); lowest precedence in suggestions |

`Ledger = { token, title, currency, members: Member[], expenses: Expense[] (sorted by date desc, id asc as tiebreak), fetchedAt, diagnostics: {skipped: Record<string, number>, statusCounts: Record<string, number>} }`.

**Refund/income semantics** (include `INCOME` in category net, or exclude?) is a product decision, not an architecture one. Architecture supports both: `aggregate.*` takes `kinds` (default `['expense']`).

### Pattern 5: Categorization as derived data over a small persisted fact set

**Persisted (the only things the user authored):**
```typescript
interface UserDataV1 {
  categories: { id: string; label: string; emoji?: string; color?: string }[]; // CUSTOM only
  nameRules: Record<string /*nameKey*/, string /*categoryId*/>;
  overrides: Record<string /*expense.id (uuid)*/, string /*categoryId*/>;
}
```
**Derived (never persisted):** suggestions, resolved category per expense, all aggregates.

Predefined categories are constants in code with **stable slug ids** (`supermercado`, `transporte`, …). Assignments reference **ids, never labels**, so renaming a custom category touches one record and breaks nothing. The ordinary labels live in code, so wording fixes ship without migrating user data.

```typescript
export type Resolved = { categoryId: string | null; source: 'override'|'rule'|'suggestion'|'none' };

export function resolveCategory(e: Expense, u: UserDataV1, known: ReadonlySet<string>): Resolved {
  const ok = (id?: string) => (id && known.has(id) ? id : null);   // dangling ids degrade to "none", never crash
  return (
    (ok(u.overrides[e.id])    && { categoryId: u.overrides[e.id],    source: 'override'   as const }) ||
    (ok(u.nameRules[e.nameKey])&& { categoryId: u.nameRules[e.nameKey], source: 'rule'     as const }) ||
    suggest(e)                 ||                                                 // { source:'suggestion' }
    { categoryId: null, source: 'none' }
  );
}
```
Precedence: exception > name rule > keyword suggestion (> optional Tricount category) > none. Insights use all four; UI marks `suggestion` visually. "Confirm suggestions in bulk" = pure reducer `confirmSuggestions(userData, ledger)` that writes `nameRules[nameKey]` for every currently-suggested name; because suggestions are derived, improving the keyword table improves not-yet-confirmed names for free. Reducer hygiene: setting an override equal to the name rule deletes the override; `deleteCategory` strips every rule/override that points to it; rule reducers never mutate input.

Suggester: a data table `{ categoryId, keywords[] }[]` seeded from the artifact, matched against `nameKey` **tokens by prefix** ("merca" matches "mercadona"), not substring (substring turns "bar" into "barcelona"). Table order = priority.

### Pattern 6: Versioned, defensive localStorage

**Keys (all prefixed `eb:`; token is case-sensitive, never lowercase it):**

| Key | Value | Notes |
|-----|-------|-------|
| `eb:app` | `{ v:1, data:{ activeToken: string \| null } }` | |
| `eb:user:<token>` | `{ v:1, data: UserDataV1 }` | **The only irreplaceable data.** Written on every mutation (small, synchronous) |
| `eb:snap:<token>` | `{ v:1, data:{ fetchedAt, snapshot } }` | Disposable (~100-300 KB for ~900 entries). Drop silently on quota error. Enables instant first paint, then revalidate (stale-while-revalidate) |

**Read path (`storage/envelope.ts`):** `getItem → JSON.parse (try)` → if `v` is greater than the app's `CURRENT` → do **not** overwrite; run read-only with a banner (an older deployment must not clobber newer data) → else apply `migrations[v] … migrations[CURRENT-1]` in order → validate with zod → on any failure copy the raw string to `eb:backup:<key>:<timestamp>` and start empty with a visible warning. **Never silently reset.**

**Migrations:** pure functions in an ordered array, each with its own committed fixture (`tests/fixtures/userdata.v1.json`) and a test "vN fixture migrates to current and validates". Add a migration only when the persisted shape changes; labels/keywords living in code means most feature work needs none.

**Port:** `storage/*` takes a `StoragePort {getItem,setItem,removeItem}`; tests inject an in-memory fake, production passes `window.localStorage`. Subscribe once to the `storage` event to rehydrate when the other tab writes.

**Persist on change from the store, not from React effects:** the store's `subscribe` callback calls `saveUserData`. Avoids effect chains and double-writes.

**Biggest operational risk, not architectural:** browser-only data is lost on "clear site data". Cheap mitigation worth putting on the roadmap: export/import of `UserData` JSON. It is a few KB, and it doubles as the way to copy tags to the partner's device without any backend (note the user's "no manual JSON export" refers to Tricount data, not tag backup).

### Pattern 7: Pure aggregation pipeline

```
Ledger.expenses ──categorizeAll(userData)──▶ CategorizedExpense[] ──filterExpenses(f)──▶ Row[] ──aggregate.*──▶ plain arrays ──▶ chart components
```

- Every function is `(rows, options) → data`, deterministic, no clock (pass `now`/range explicitly), no mutation, integer minor units throughout, explicit tie-breakers in sorts.
- Month axis is zero-filled from the filter range (or ledger min..max) by a pure `monthRange(from,to)`, so charts have no holes and tests assert exact arrays.
- `sumByMonth(rows, { stackBy: 'category' | 'payer' | null })` returns `{ month, total, parts: Record<id, number> }[]`.
- Charts receive finished arrays; chart-library data massaging lives in a thin adapter in `ui/`, not in `domain/`.
- **Invariant tests** that catch most bugs without hand-computed numbers: for any filtered `rows`, `sum(byCategory) === sum(byMonth) === sum(byPayer) === sum(rows.amountMinor)`; `byMonth` months are contiguous; filtering by every category separately and summing equals unfiltered.
- Memoize in selectors keyed on `(ledger.fetchedAt, userData, filters)`. ~900 rows means no worker, no virtualization pressure beyond list rendering.

---

## Data Flow

### Request Flow (load a tricount)

```
User pastes link ─▶ parseTricountInput ─▶ token ─▶ appState.activeToken (localStorage)
                                                         │
          ┌──────────────────────────────────────────────┘
          ▼
 snapCache hit? ──yes──▶ render immediately (stale) ─┐
          │ no                                        │ in parallel
          ▼                                           ▼
 fetch /api/tricount/<token> ─▶ proxy: validate ─▶ getSession (memory | device-token login)
                                         ─▶ GET upstream /registry?public_identifier_token=
                                         ─▶ project() allowlist ─▶ Snapshot JSON
          ▼
 zod.parse(Snapshot) ─▶ normalizeSnapshot ─▶ Ledger ─▶ (write snapCache)
          ▼
 selectors: categorizeAll(Ledger, UserData) ─▶ filter ─▶ aggregate ─▶ UI
```

### State Management

```
UserData store (hydrated from eb:user:<token>)
   ▲  dispatch(pure reducer from domain/categorize)       │ subscribe → saveUserData
   │                                                       ▼
UI actions ◀── selectors (memoized) ◀── Ledger (query cache) + UserData + filters
```
Server state (Ledger) and user state (UserData) are separate stores with separate lifecycles; filters are ephemeral UI state (URL or component state, not localStorage).

### Key Data Flows

1. **First run:** no token → setup screen → token stored → fetch → Expenses tab with suggestions pre-filled → user bulk-confirms.
2. **Tag by name:** UI dispatches `assignName(nameKey, categoryId)` → `UserData` changes → persisted → selectors recompute → both tabs update; all current and future expenses with that `nameKey` follow.
3. **Exception:** `overrideExpense(expenseId, categoryId)`; wins over the rule.
4. **Refresh:** manual button plus refetch on window focus with a minimum interval. The proxy is stateless per request except the session cache.
5. **Upstream 422:** proxy returns `UPSTREAM_CLIENT_OUTDATED`; the client shows a specific message and keeps rendering the cached snapshot if present. Fix is an env var change.

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 2 users, ~900 entries (actual) | Everything above. Response ~100-300 KB projected, far below Vercel's 4.5 MB function response limit (HIGH, official). Per-request cost: 1 upstream GET (+1 login per cold start / ~7 days) |
| Tens of tricounts / more users | Add a token allowlist or auth in front of the proxy; consider an explicit per-token rate limit (Vercel Firewall). Still no DB needed for read-only |
| Shared tags across devices | First time a backend is justified (it is out of scope). `UserDataV1` is already a small, mergeable document per token, so the migration is "sync one JSON blob", not a redesign |

### Scaling Priorities

1. **First bottleneck:** none at this size. If a tricount ever exceeded ~4 MB projected, stream or paginate; the first thing to check is whether the upstream `Pagination` key applies to `all_registry_entry` (unverified).
2. **Second:** abuse of the public proxy URL: token-format validation, optional `TRICOUNT_ALLOWED_TOKENS`, Vercel Firewall rate limit.

---

## Anti-Patterns

### Anti-Pattern 1: Generic pass-through proxy
**What people do:** forward `/api/upstream/*` with credentials attached because it is "simpler".
**Why it's wrong:** turns a read-only dashboard into a public, authenticated gateway that can create/edit/delete the couple's transactions or delete tricounts. Also couples the client to unofficial upstream shapes.
**Do this instead:** one route, one upstream GET, allowlisted output.

### Anti-Pattern 2: Using `registry-synchronization` for reads
**What people do:** copy the "join tricount" flow from `API.md`.
**Why it's wrong:** it mutates the proxy account's state and grants write capability over the real tricount.
**Do this instead:** `GET /registry?public_identifier_token=` (verify in the spike).

### Anti-Pattern 3: Money as floats, dates through `Date`
**What people do:** `parseFloat("-12.50")`, `new Date("2026-03-30 14:30:00.000000")`.
**Why it's wrong:** float drift breaks sum-equality invariants; the date string is not ISO (engines disagree on parsing, and it is timezone-ambiguous), shifting expenses across months.
**Do this instead:** decimal-string → integer minor units; slice `YYYY-MM-DD`.

### Anti-Pattern 4: Tagging by label, row index or display text
**Why it's wrong:** renaming a category orphans every assignment; list reorders break index-based keys.
**Do this instead:** stable category ids, `nameKey` for rules, entry `uuid` for exceptions.

### Anti-Pattern 5: Persisting derived data
**What people do:** save suggestions or aggregates to localStorage "for speed".
**Why it's wrong:** goes stale, needs migrations when rules change, can contradict source data.
**Do this instead:** persist only user-authored facts; derive the rest in memoized selectors.

### Anti-Pattern 6: Aggregation inside components or chart config
**Why it's wrong:** untestable without rendering; every chart re-implements slightly different filtering.
**Do this instead:** `domain/aggregate` functions with invariant tests; charts receive arrays.

### Anti-Pattern 7: Secrets with a client-visible prefix
**What people do:** put the device token in `VITE_*` env vars so the "frontend can use it".
**Why it's wrong:** inlined into the public JS bundle.
**Do this instead:** plain `TRICOUNT_*` names, read only in `server/config.ts`.

### Anti-Pattern 8: Unbounded or eager auth
**What people do:** retry on 401 in a loop; log in at import time.
**Why it's wrong:** hammering an unofficial API risks blocking the installation (which cannot be re-registered with the same UUID).
**Do this instead:** lazy, single-flight login; retry once; then surface `UPSTREAM_AUTH`.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Tricount (bunq) `api.tricount.bunq.com` | Server-side only; headers `User-Agent` (configurable), `app-id`, fresh `X-Bunq-Client-Request-Id` per request, `X-Bunq-Client-Authentication` (device token for login, session token for data) | Response items are single-key objects `{Token:{…}}`; **merge into a map, don't index by position.** `all_registry_entry` items are wrapped `{RegistryEntry:{…}}`, memberships wrapped `{RegistryMembershipNonUser:{…}}` (client iterates `for key, value in item`; do the same, don't hardcode the wrapper key). Payer may arrive as `membership_uuid_owner` or nested `membership_owned`; allocation member may arrive as `membership_uuid` or nested `membership`. Handle both |
| Vercel | One project: static SPA + `api/` function; env vars per environment; `vercel dev` locally | Web-standard handler (`export default { fetch(request) {…} }` or `export function GET`) is supported by the Node runtime. Use TypeScript in `api/`; if the project uses `"type":"module"`, run a smoke deploy early to confirm relative imports of `server/` and `shared/` resolve (extension/ESM handling is the classic gotcha) |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Browser ↔ proxy | `GET /api/tricount/:token`, JSON validated by zod against `shared/snapshot.ts` | Only network boundary in the app. Version the contract with `schema: 1` |
| `server/` ↔ `api/` | Plain function calls | `api/` file stays trivial so `server/` is unit-testable with a mocked `fetch` and recorded raw fixtures |
| `data/` → `domain/normalize` | Typed `TricountSnapshotV1` in, `Ledger` out | Normalize is the only consumer of upstream conventions |
| state ↔ `domain/*` | Direct pure calls; reducers return new `UserData` | No domain function reads storage or time |
| state ↔ `storage/` | `load`/`save` with injected `StoragePort` | Storage never imports domain business rules, only the `UserData` type and its schema |

---

## Suggested Build Order (dependencies)

```
(1) register script ─▶ (2) proxy+session ─▶ deploy+smoke ─▶ (3) capture-fixture ─┐
                                                                                 ▼
(4) shared/snapshot + project.ts ◀── fixture            (5) domain: money,names,token,normalize ◀─ fixture
                                                                  │
(6) storage envelope+migrations (independent, parallel) ─┐        ▼
                                                          ├─▶ (8) state + setup screen + fetch + Expenses list
(7) domain: categorize, suggest, filter, aggregate ───────┘        │
        (needs only Ledger type + fixture; parallel to 6)          ▼
                                                     (9) tagging UI, custom categories, bulk-confirm
                                                     (10) Insights tab (needs 7, 8; benefits from 9)
```

Roadmap implications (coarse granularity):

1. **Upstream access + proxy (riskiest, first).** Registration script, session handling, `GET /registry` read, projection, deploy, captured redacted fixture. Output unblocks everything and settles the "Validate in the first spike" list. Nothing else should be built on assumptions about the payload before this.
2. **Domain core + persistence + Expenses list.** `money`, `names`, `token`, `normalize`, `storage` (with migrations from day one, even at v1), app shell, token entry, fetch/cache, searchable list. The pure domain modules and `storage/` can run as parallel plans against the fixture while phase 1 finishes.
3. **Categorization.** Name rules, exceptions, predefined + custom categories, keyword suggestions, bulk confirm. Pure reducers first (with tests), then UI.
4. **Insights.** `aggregate` (can be written and invariant-tested earlier, in parallel with 3), filters, charts for category / month / payer.

Research flags: phase 1 needs hands-on spike (unverified upstream behavior, ESM/function packaging on Vercel). Phases 2-4 are standard patterns; the only judgment calls are refund/income semantics and the suggestion keyword table.

---

## Validate in the first spike (assumptions not yet confirmed against the live API)

1. `GET /registry?public_identifier_token=<t>` for a tricount **not joined/synced** by the proxy account returns the full `Registry` with `all_registry_entry` (library source says yes; `API.md` prose emphasizes sync).
2. Entry count equals expectation (~900 for the user's tricount) and the envelope `Pagination` key does not truncate `all_registry_entry`.
3. Distinct values of entry `status` and `type_transaction` in real data; how deleted entries appear (library enum has only ACTIVE/INACTIVE/SETTLED); meaning of SETTLED.
4. Timezone/format of `date` (assumed naive `YYYY-MM-DD HH:MM:SS.ffffff`).
5. Whether device-token re-login returns the same `UserPerson.id` and whether it invalidates earlier session tokens.
6. The actual shape of `membership_owned` and allocation `membership` in the real payload (client handles both flat uuid and nested forms).
7. Real token format (length/charset) to finalize the validation regex.
8. Whether `member.alias.display_name` is populated with the couple's real names or the default "tricount participant".
9. Projected response size for 900 entries (expected well under 1 MB).
10. Vercel function packaging: TS + shared imports from outside `api/`, and cold-start login latency.

## Sources

- Tricount API reference, `API.md` (Authentication, registry endpoints, Data Structures, Known Behaviors): https://github.com/elrandar/tricount-api/blob/main/API.md (local copy read) — MEDIUM (reverse-engineered, unofficial)
- `elrandar/tricount-api` client source, `get_tricount`/`authenticate`/`from_dict` parsing: https://raw.githubusercontent.com/elrandar/tricount-api/main/src/tricount/client.py — MEDIUM (primary source for GET-without-sync and wrapper-key handling)
- Vercel Node.js runtime (handler signatures, `api/` one-function-per-file, keep shared code outside `api/`, TypeScript support): https://vercel.com/docs/functions/runtimes/node-js (lastUpdated 2026-12-16) — HIGH
- Vercel Functions limits (4.5 MB response, memory, duration): https://vercel.com/docs/functions/limitations (lastUpdated 2026-12-11) — HIGH
- Vercel environment variable limits (64 KB combined for Node runtimes): https://vercel.com/docs/environment-variables and https://vercel.com/changelog/16x-larger-environment-variable-storage-up-to-64kb — HIGH
- Vercel Runtime Cache (regional, ephemeral) and warm-instance reuse discussion: https://vercel.com/docs/runtime-cache , https://vercel.com/kb/guide/improve-function-cold-start-performance-on-vercel — MEDIUM (module-level state lifetime is not an explicit guarantee; Fluid compute concurrency per instance reported by third parties)
- Project context: `/Users/franco.colman/Workspace/expenses-bridge/.planning/PROJECT.md`

---
*Architecture research for: two-user expense-insights SPA with read-only Tricount proxy*
*Researched: 2026-12-29*
