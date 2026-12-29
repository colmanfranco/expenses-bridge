# Pitfalls Research

**Domain:** Frontend expense-insights app (Spanish UI, localStorage, 2 users) on top of a thin read-only Vercel proxy to the unofficial Tricount/bunq API
**Researched:** 2026-12-29
**Confidence:** MEDIUM overall. Upstream behavior is reverse-engineered and changes without notice (three breaking changes in ~5 weeks). Items marked `[VERIFY]` could not be confirmed from docs and must be settled by the Phase 1 spike against the real tricount.

Phase names used below are provisional (the roadmapper may rename or merge them):
**P1** Proxy and upstream access, **P2** Frontend core (token input, normalization, storage, Expenses tab), **P3** Categorization, **P4** Insights/charts.

---

## Critical Pitfalls

### Pitfall 1: Registering the installation from inside the function (lost device token = locked out forever)
**Confidence:** HIGH (API.md, troubleshooting.md, client.py)

**What goes wrong:**
The natural serverless pattern is "if no credentials, register a new installation, then log in". Since 2026-12-19 an `app_installation_uuid` can be registered exactly once. A re-register returns HTTP 400 "Cannot register device. The provided UUID is already in use." Later logins must send the **device token** from the first registration as `X-Bunq-Client-Authentication` (not the session token, which gives 403 "Superfluous authentication"). Credentials whose device token was not saved can never log in again. Upstream's own daily check broke on exactly this (issue #7), and `tricount-api` < 0.1.6 users were stranded.

**Why it happens:**
Vercel functions cannot write back to environment variables, so the one-time response (`TokenDevice.token`) has nowhere durable to go. Code written from pre-Dec-19 examples (the Python snippet in API.md's older forms, many blog posts) registers on every cold start. Each cold start would burn a UUID and a unique RSA key, and still lose the device token.

**How to avoid:**
- Registration is a **local one-off script** (`scripts/register-tricount.ts`), never part of the request path. It generates app UUID + RSA-2048 keypair, registers once, and prints `TRICOUNT_APP_ID`, `TRICOUNT_PUBLIC_KEY_PEM` and `TRICOUNT_DEVICE_TOKEN` for pasting into Vercel env vars (mark them Sensitive).
- Export the public key as **PKCS1 PEM** (`BEGIN RSA PUBLIC KEY`). Node's `generateKeyPairSync` defaults to SPKI (`BEGIN PUBLIC KEY`); the API doc specifies PKCS1 `[VERIFY: server may accept both]`. Pass `{ type: 'pkcs1', format: 'pem' }`.
- Re-login sends the same body (`app_installation_uuid`, `client_public_key`, `device_description`) plus the device token header. So all three values must be stored, not only the token. Private key is not needed (no request signing).
- The runtime function has no "register" code path at all. Missing/invalid creds means a clear 500 `PROXY_NOT_CONFIGURED`, not an attempt to register.
- Print the output once, store it in a password manager as well as Vercel, and git-ignore any local creds file. The planning docs are committed to git, so never paste values into `.planning/`.
- Never run the register script casually: each run permanently consumes a UUID and a key. Treat a lost device token as "register new credentials" (see Recovery).

**Warning signs:**
HTTP 400 "UUID is already in use" in function logs; login works locally but fails in prod (or the reverse) because creds were registered twice; PEM-parsing errors from a mangled multi-line env var.

**Phase to address:** P1.

---

### Pitfall 2: Stale or malformed User-Agent (422) and the "fix without code change" that still needs a redeploy
**Confidence:** HIGH (issue #2, troubleshooting.md, client.py comments)

**What goes wrong:**
Tricount rejects clients by app version. Observed history: 2026-11-16 422 "Please update your app" (UA 7.0.7); 2026-12-13 422 "Invalid client request" (UA used Play Store package `com.tribab.tricount.android`, backend now rejects that prefix); 2026-12-19 the one-registration rule. The current known-good UA is `com.bunq.tricount.android:RELEASE:14.10.1:500004160:ANDROID:13:C`. Expect it to break again.

**Why it happens:**
Unofficial API pinned to a mobile-app version. The error strings are generic, so a stale version and a wrong package prefix look the same to the user. Also: Vercel env var changes only apply to **new deployments**, so "configurable via env var" means "edit env var, then redeploy", not instant.

**How to avoid:**
- Store the **entire** UA string in one env var (`TRICOUNT_USER_AGENT`) with the current string as the code default. Do not template only the version: the build number (`500004160`) moves with it, and the `com.bunq.tricount.android` prefix is mandatory.
- Proxy maps upstream errors to a stable contract the UI can render: 422 + "update your app" -> `UPSTREAM_CLIENT_OUTDATED`, 422 + "Invalid client request" -> `UPSTREAM_CLIENT_REJECTED`, 429 -> `UPSTREAM_RATE_LIMITED`, 401/403 -> `UPSTREAM_AUTH`. The UI shows a Spanish message per code and the last-good snapshot (Pitfall 14), not a generic error.
- Log the upstream status + `error_description` (never the body of successful responses).
- Early-warning: watch the upstream repo (`elrandar/tricount-api` releases/issues; its daily API-check action turns red first). The repo's `client.py` `USER_AGENT` constant is the canonical place to copy the next value from.
- Document the 3-step fix in a README runbook: copy new UA, set env var, redeploy.
- Do not send the browser's UA or any client-supplied headers upstream; build all upstream headers server-side (`User-Agent`, `app-id`, fresh UUID `X-Bunq-Client-Request-Id` per request, auth).

**Warning signs:**
Sudden 502s from `/api/*` with upstream 422; upstream repo issues titled "422".

**Phase to address:** P1 (env var + error contract + runbook); P2 (UI messaging).

---

### Pitfall 3: Burning the "coffee break" rate limit (HTTP 429) with the dev loop, refresh storms, and login-per-request
**Confidence:** MEDIUM (upstream issue #10 is an observation, not documented policy; limits for pure reads are not characterised `[VERIFY]`)

**What goes wrong:**
Tricount answers 429 "You're using the tricount app faster than expected... coffee break" with **no Retry-After**. Reported: calls seconds apart 429 after a few writes; auth and read calls count; 55-60 min gaps always succeed, 35-45 min gaps succeed in bursts then 429 (cumulative bucket); lockouts of 10 min to ~1 h. troubleshooting.md: "fetch a tricount once and work on the returned object rather than fetching it in a loop."

**Why it happens (specific to this project):**
- A naive proxy does login + GET on every request = 2 upstream calls per page load.
- React `StrictMode` double-invokes effects in dev, and Vite/`vercel dev` hot reloads re-fetch: dozens of upstream calls during one afternoon of UI work.
- A "Refresh" button or `visibilitychange` auto-refetch hammers upstream.
- Unknown whether the limit is per device token, per user, or per egress IP. Vercel egress IPs are shared across tenants, so a noisy neighbor could theoretically trip an IP-scoped limit `[VERIFY]`.

**How to avoid:**
- **Develop against a recorded fixture.** Fetch the real tricount once, save it as `fixtures/registry.json` (git-ignored: it is private financial data), and run P2-P4 UI work against a mock of `/api/tricount`. Hit live upstream only in the P1 spike and for deliberate integration checks.
- Cache the **normalized result** in the proxy (Vercel Runtime Cache, TTL 5-15 min, keyed `expenses-bridge:registry:<token>`), plus `Cache-Control: s-maxage` / `stale-while-revalidate` on the response so repeat loads never reach the function.
- Frontend: fetch on explicit user action and on first load only; client-side cooldown (e.g. 60 s) on the refresh button; dedupe in-flight requests; never fetch inside an effect without an abort/once-guard; no polling.
- On 429: **do not retry**. Return `UPSTREAM_RATE_LIMITED` plus whatever stale copy exists, and show "Tricount pidió una pausa, mostrando datos de hace X".
- Reuse the session token across invocations (Pitfall 4) so a request is 1 upstream call, not 2.
- No health-check/uptime pinger against the proxy: it would consume the budget.

**Warning signs:**
First 429 during development; function logs showing >1 upstream login per hour; cold-start count correlated with 429s.

**Phase to address:** P1 (caching, no-retry, spike to characterize limits); P2 (frontend cooldown, fixture-driven development).

---

### Pitfall 4: Session-token handling that ignores serverless realities
**Confidence:** MEDIUM (Vercel facts HIGH; bunq session semantics `[VERIFY]`)

**What goes wrong:**
Session tokens live 7 days (`session_timeout: 604800`). In module memory they survive only while the instance is warm; each new cold start or parallel instance logs in again (a new upstream call each, see Pitfall 3). The Runtime Cache (`getCache` from `@vercel/functions`) is regional, ephemeral and LRU-evicted ("not a good fit for data that must be retained for its full TTL"); on Hobby it is **shared across all projects in the team**. Items max 2 MB.

**Why it happens:**
"No persistent memory" is understood but then solved by "login every request", or by assuming the cache is durable and never handling a miss/eviction.

**How to avoid:**
- Treat the session token as a **disposable optimization**: lookup order is module memory -> Runtime Cache (`expenses-bridge:session`, TTL ~6 days, set shorter than 7) -> device-token login. Any miss/eviction transparently re-logs in. The device token in env is the only source of truth.
- On upstream 401/403 for a cached token: drop it, log in **once**, retry the original request **once**. Never loop.
- Single-flight the login within an instance (share one in-flight promise) so concurrent requests on a cold instance don't each log in.
- Do not store the session token in a response header, in logs, or in the browser.
- Namespace cache keys with the project name (Hobby shares the cache across the team's projects).
- `[VERIFY in spike]` whether a new login invalidates the previous session token (parallel instances could then evict each other's sessions). If yes, prefer a single region and accept re-login on 401; if no, ignore.
- Set the function region near Tricount's servers/users (default is `iad1`; Europe is the likely better choice for a EUR/Spanish user) in `vercel.json`. Hobby supports one region.

**Warning signs:**
Login count in logs roughly equal to request count; intermittent 401s on parallel requests.

**Phase to address:** P1.

---

### Pitfall 5: The proxy becomes an open relay
**Confidence:** HIGH (design analysis; Vercel WAF facts from docs)

**What goes wrong:**
Anyone who learns the deployment URL can call the function. A generic forwarder (`/api/tricount/[...path]` that proxies method + path + body) would expose the **write** endpoints (create/edit/delete entries, rename members, link member, delete tricount: Tricounts are writable by anyone with the share token) under your one device identity. Even a read-only proxy that accepts any token lets strangers (a) read any tricount whose token they have, (b) burn your shared 429 budget, locking out you and your partner for an hour.

**Why it happens:**
"Thin proxy" is implemented as a pass-through for convenience. CORS is then "fixed" with `Access-Control-Allow-Origin: *`.

**How to avoid:**
- Expose **exactly one operation**: `GET /api/tricount?token=...` (or a `POST` body) that calls one hard-coded upstream URL: `GET {BASE}/v1/user/{userId}/registry?public_identifier_token=...`. No client-controlled path, method, headers or upstream host. Reject any other method with 405.
- **Token allowlist in env** (`ALLOWED_TRICOUNT_TOKENS`, comma-separated). Validate against a strict regex first (`^t[A-Za-z0-9]+$`, case-sensitive), then against the allowlist, then build the upstream URL with `URLSearchParams`. Consequence to put in the roadmap: pasting a *different* link requires updating the env var and redeploying; this is the intended trade-off for "narrowly scoped" and is acceptable for one tricount.
- Prefer `GET /registry?public_identifier_token=` (read-only, no side effects). **Do not call `registry-synchronization`** unless the spike shows reads fail without it: that call "joins" the tricount into the proxy identity's account (a mutation of upstream state) and only exists for write access. Never expose or implement link/rename/delete/create endpoints in the proxy (also prevents the documented side effect where linking renames a member to "tricount participant" for everyone).
- Same-origin only: the frontend and function share a Vercel project, so **no CORS headers at all**. Do not add `Access-Control-Allow-Origin: *`.
- Reject unknown query params (stops CDN cache-busting via `?x=1`, which would force upstream calls).
- Bound upstream calls independent of caller count: CDN `s-maxage` + Runtime Cache TTL (Pitfall 3).
- Backstop: one Vercel WAF rate-limit rule on `/api/*` (Hobby allows 1 rate-limit rule within 3 custom rules; fixed window) `[VERIFY plan features in dashboard]`.
- Optional hardening if the URL leaks: a shared passcode header the couple enters once. Not needed if the allowlist + caching are in place; record as a deferred option, not a requirement (PROJECT.md says no auth).
- Do not log full URLs with tokens or response bodies; Vercel retains runtime logs.

**Warning signs:**
Function invocations from unknown IPs/regions in Vercel logs; 403 allowlist rejections in logs; upstream 429s with no corresponding UI activity.

**Phase to address:** P1 (design, before any frontend work depends on the contract).

---

### Pitfall 6: Response payload and field exposure (4.5 MB function limit, unknown pagination, leaking everything upstream returns)
**Confidence:** HIGH for the limit (Vercel docs, lastUpdated 2026-12-11); MEDIUM for payload size and pagination `[VERIFY]`

**What goes wrong:**
Vercel function responses are capped at **4.5 MB** (non-streamed): over that returns 500 `FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE`. The raw registry embeds every entry with nested membership objects, allocations (each with a membership object), attachment metadata and URLs. ~900 entries at a few KB each can approach or exceed that, and it grows monthly: the app works for a year, then breaks. Separately, the API envelope includes a `Pagination` object; whether `all_registry_entry` is truncated for large tricounts is undocumented. A truncated list silently under-reports spending.

**How to avoid:**
- The proxy returns a **projection**, not the raw body: per entry only `uuid, id, date, description, type_transaction, status, amount.value/currency, amount_local?, owner membership uuid, allocations[{member uuid, amount}], category/category_custom`; plus members `{uuid, name, status}` and registry `{title, currency}`. This both shrinks the payload by an order of magnitude and stops attachment URLs and other personal data reaching the browser, and the browser localStorage.
- Check size in the spike: `curl -so /dev/null -w '%{size_download}'` against production data, and record headroom in the roadmap.
- Compare the entry count with the Tricount app's own count. Suspiciously round counts (50, 100, 200) indicate truncation. If `Pagination.older_url`-style links exist, follow them server-side.
- The browser should not store the raw payload either (localStorage quota; Pitfall 13).

**Warning signs:**
500 `FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE`; entry count different from the Tricount app; newest or oldest month missing.

**Phase to address:** P1 (projection + count check); P2 (reconciliation).

---

### Pitfall 7: Treating every registry entry as "spending"
**Confidence:** HIGH for types/sign (API.md); MEDIUM for `status` semantics `[VERIFY]`

**What goes wrong:**
`type_transaction` is `NORMAL` (expense, negative amount), `INCOME` (positive; refunds/money received) or `BALANCE` (a reimbursement between members, positive). Summing `Math.abs(amount)` over everything (the easy way to "flip the sign") counts settlement transfers and refunds as spending, inflating totals and polluting categories ("Merca" refunds, "Pago de Ana" settlements). `status` has `ACTIVE`, `INACTIVE`, `SETTLED` in upstream's enum; upstream's own CSV-export example filters to `ACTIVE` only. For a spending dashboard, dropping `SETTLED` could silently remove all past expenses once a settlement happens; keeping `INACTIVE` could include deleted entries. `[VERIFY]` which statuses appear on the real tricount.

**How to avoid:**
- Single normalization function at the proxy->app boundary that converts raw entries to a domain type: `{ kind: 'expense' | 'income' | 'transfer' | 'unknown', amountMinor: number (always positive for spending), ... }`. Components never see signs or raw enums.
- Spending = `type_transaction === 'NORMAL'` with negative amount. `BALANCE` is never spending. `INCOME` is excluded from spending in v1 and shown as a separate count/total so the user can see what was left out ("N reembolsos/ingresos excluidos"); netting refunds against categories is a decision to confirm with the user.
- Tally `status` values on the real data in the spike, then decide explicitly; document the decision. Likely: include `ACTIVE` and `SETTLED`, exclude `INACTIVE` `[VERIFY]`.
- Unknown `type_transaction`/`status` values must not throw (upstream Python enums do): map to `unknown`, exclude from spending, and count them in a visible "excluded" line.
- **Reconciliation acceptance test:** the Tricount app shows total spent for the group. App total (NORMAL, included statuses) must equal it to the cent. Also use the existing artifact's manual JSON export as a golden fixture: monthly and per-category totals should match its numbers or the differences must be explainable.

**Warning signs:**
Total higher than Tricount's total; a spike in the month of a settlement; entries named "Reembolso"/"Pago" in top categories; total lower than expected after a settlement.

**Phase to address:** P2 (normalization), verified again in P4 totals.

---

### Pitfall 8: Money arithmetic and the wrong amount field
**Confidence:** HIGH (API.md "Amount Storage", "Odd Amount Splitting", `amount_local`)

**What goes wrong:**
- Amounts are **decimal strings in full currency units** (`"-25.50"`, `"-507"`), not cents. Treating them as cents is a 100x error; `parseFloat` and summing floats gives `0.30000000000000004`-style drift and totals that disagree by a cent between a chart and a table.
- Entries in a foreign currency carry `amount` (in the tricount's currency) and `amount_local` (original currency) plus `exchange_rate`. Using `amount_local` mixes currencies in one sum.
- Odd-cent splits are stored exactly (253 + 254 = 507) while the Tricount app displays floored halves. Recomputing a share as `amount / 2` disagrees with data and with the app. The extra unit consistently goes to the same person.
- Rounding each category/month separately makes the parts not add up to the grand total.

**How to avoid:**
- Parse strings to **integer minor units** once, in normalization (`"-25.50"` -> 2550 via string split, using the currency's decimals; EUR = 2). Do all sums as integers; convert to a display string only at the edge via `Intl.NumberFormat`.
- Always use `amount` (tricount currency), never `amount_local`. Assert `amount.currency === registry.currency`; entries that differ go to the "excluded/unknown" bucket and are surfaced.
- Never use `toFixed` on aggregates and never sum displayed (rounded) values. For percentages, use largest-remainder rounding so shown percentages add to 100.
- v1 "who paid" uses only the owner membership. If per-person share is added later, sum `allocations[].amount`, never divide. Add a normalization-time check that `sum(allocations) === amount`; flag mismatches rather than silently trusting.

**Warning signs:**
Totals off by 1-2 cents versus Tricount; sum of category bars != headline total; JPY-style "per-unit" amounts appear in a EUR chart.

**Phase to address:** P2 (money module with unit tests: `"-507"`, `"-395.00"`, `"15.5"`, `"0"`); P4 (percentages).

---

### Pitfall 9: Dates without a timezone, parsed with `new Date()`
**Confidence:** HIGH for format (API.md: `YYYY-MM-DD HH:MM:SS.ffffff`); I verified in Node that the parse is local-time; Safari behavior is from known engine differences `[VERIFY on iOS]`

**What goes wrong:**
The upstream date is `"2026-03-30 14:30:00.000000"`: no timezone, a space instead of `T`, six fractional digits. `new Date(str)` is implementation-defined for this shape: V8 parses it as local time, Safari (the partner may use an iPhone) has historically returned `Invalid Date` for space-separated forms. Adding a `Z` shifts month boundaries for entries near midnight. Grouping by `getMonth()` of a shifted date moves a 00:30 expense on the 1st into the previous month.

**Why it matters here:**
Monthly buckets are the core chart. The artifact's monthly numbers were based on the dates the manual export showed.

**How to avoid:**
- Never construct a `Date` for bucketing. Slice the string: `date.slice(0, 10)` for the day, `slice(0, 7)` for the month key (`'2026-03'`). Compare keys as strings.
- Determine in the spike whether upstream timestamps are UTC or local by comparing 3-4 entries added near midnight with what the Tricount app displays. Record the finding; if UTC and the users are in Europe/Argentina, decide whether to shift. Default: use the string as-is, matching what Tricount shows.
- Format month labels from the key, not from a `Date` in the browser's timezone (`new Date(2026, 2, 1)` is safe; `new Date('2026-03-01')` is UTC midnight and renders as Feb 28 in negative-offset zones).

**Warning signs:**
"Invalid Date" on iPhone only; an expense listed on the 1st appearing in last month's bar; Sept 2024 or the current month totals different from the app.

**Phase to address:** P2 (date util with tests); P4 (labels).

---

### Pitfall 10: Categories modeled by name instead of stable ID (delete/rename corrupts assignments)
**Confidence:** HIGH (design analysis)

**What goes wrong:**
If assignments store the category *name* (`{"merca": "Supermercado"}`), then renaming a custom category orphans every assignment, deleting one leaves dangling references (`categories[id]` is `undefined` -> chart crashes or silently drops that spend, so totals no longer reconcile), and creating a custom category named like a predefined one ("Ocio") creates duplicates. Seeded predefined categories collide with future app-defined ones.

**How to avoid:**
- Each category has an immutable ID: predefined `std:supermercado` (seeded, versioned), custom `cus:<uuid>`. Assignments store IDs only. Names, colors and order live on the category record and can change freely.
- Resolve through one function `categoryFor(entry)` that returns an ID or `UNCATEGORIZED`; unknown/dangling IDs resolve to `UNCATEGORIZED` rather than throwing, and a startup integrity pass logs/repairs them.
- **Delete flow:** show how many names and expenses use the category; require choosing "mover a otra categoría" or "dejar sin categoría"; then remove rule entries and exceptions pointing to it in one atomic storage write. Prefer allowing predefined categories to be *hidden* rather than deleted.
- Enforce unique names case/accent-insensitively (reuse the normalizer from Pitfall 12) with a Spanish validation message.
- Never name the fallback bucket "Otros" (it collides with predefined `otros`); use "Sin categoría" for no assignment and keep "Otros" as a real category.

**Warning signs:**
Chart total != headline total after deleting a category; console `undefined` access on category lookups; two categories rendering identically in the legend.

**Phase to address:** P3 (data model must be right before tagging UI is built); P2 must reserve the storage shape.

---

### Pitfall 11: Ambiguous precedence between exceptions, name rules and suggestions
**Confidence:** HIGH (design analysis; behavior copied from the artifact)

**What goes wrong:**
Three category sources exist: per-expense exception, per-name rule, keyword suggestion. Common bugs: tagging a name overwrites the user's earlier exceptions; an exception is keyed by row index or `id` that shifts or by name (so it also hits siblings); suggestions get persisted as if confirmed, so editing keyword rules later changes nothing; "insights use suggestions until confirmed" and "bulk confirm" disagree because suggestions were computed per expense while confirmation is per name; an exception equal to its rule never gets cleaned.

**How to avoid:**
- Fixed precedence, implemented in one pure function and covered by a table-driven test: **exception (by entry `uuid`) > name rule (normalized name key) > keyword suggestion (computed, never stored) > uncategorized**. Return `{ categoryId, source: 'exception'|'rule'|'suggestion'|'none' }` so UI and charts can show which is which (and charts can dim unconfirmed suggestions).
- Key exceptions by the entry `uuid` (stable across description edits), not array position or numeric `id` alone.
- Setting a name rule must **not** delete exceptions; instead, show "N excepciones" on the rule and offer "quitar excepciones". Setting an exception to the same category as the rule removes the exception.
- Suggestions are computed at render from the current keyword table, per normalized *name* (so bulk confirm writes one name rule per name). Confirm = write rule(s). A suggestion never writes storage.
- Keyword matching on normalized *tokens*/word boundaries, not substring (`bar` matches "Barcelona", "Carrefour Barnasud"; `nafta` should not match "naftalina"). First-match wins with an explicit ordered list; log ambiguous multi-matches for tuning.
- Future expenses with an already-tagged name must get the rule automatically on next fetch (core requirement): test with an entry added after the rule.

**Warning signs:**
User changes a rule and an expense "keeps the old category"; confirmed suggestions reappear as suggestions; counts in "sin categorizar" are off between tabs.

**Phase to address:** P3.

---

### Pitfall 12: Name normalization that is too weak (or too strong)
**Confidence:** HIGH (verified specifics in Node: NBSP is stripped by `trim()`, zero-width space is not; NFD+`\p{M}` strips accents)

**What goes wrong:**
Spanish descriptions arrive as "Merca", "merca ", "MERCA", "Mercá", "Café ☕️", "Nafta  ", with NBSP/zero-width characters from phone keyboards and emoji variation selectors. Weak normalization leaves 4 variants of "Merca" each needing a tag; over-aggressive normalization ("strip digits and punctuation") merges "Merca 1" with unrelated names or "Alquiler 2025" with "Alquiler 2024" incorrectly. Changing the normalizer later silently orphans every stored rule key.

**How to avoid:**
- Key = `NFKC` -> `NFD` + strip `\p{M}` -> `toLocaleLowerCase('es')` -> strip emoji/variation selectors (`\p{Extended_Pictographic}`, `\uFE0F`, `\u200B-\u200D`, `\u2060`, `\uFEFF`) -> collapse whitespace (including NBSP) -> trim. Do **not** strip digits or inner punctuation by default (conservative: separate keys is recoverable, wrongly merged names are not).
- Keep the original description for display; show the user the grouped variants ("Merca, merca, MERCA (3)") so merging is visible.
- Store a `normalizerVersion` next to rules; on version change, re-key stored rules with a migration, never silently.
- Empty/whitespace-only descriptions produce no name key: they are "sin concepto" and only taggable per expense (otherwise one tag hits every untitled expense).
- Use `Map` (or prefixed keys) for rule storage: a plain object breaks on names like `constructor`/`__proto__`.
- Unit-test with the real names from the artifact's export (Merca, Ametller, Nafta, etc.) plus accent/case/emoji/NBSP/ZWSP cases.

**Warning signs:**
"Sin categorizar" list contains visually identical names; renamed upstream expenses lose categories; tagging "Merca" does nothing for "MERCA".

**Phase to address:** P3 (normalizer used by P2's expense list grouping, so build it as a shared util in P2).

---

### Pitfall 13: localStorage treated as durable, and one blob for everything
**Confidence:** MEDIUM-HIGH. Safari ITP behavior is documented by WebKit but enforcement has been inconsistent in bug reports `[VERIFY on target devices]`; quota facts are general browser behavior

**What goes wrong:**
- Safari's ITP deletes script-writable storage (including localStorage and IndexedDB) after **7 days of Safari use** without user interaction on the site (counted in days of Safari use, not calendar days; Home Screen web apps are treated differently). A couple opening this app monthly, on an iPhone, can lose all their tags/custom categories with no error. Tagging effort is the only thing the app owns that can't be re-fetched.
- Because storage is per device, the partner's tags diverge from yours (accepted by the user), and a cleared site data/new phone loses everything.
- Storing the cached expenses and the tags under one key means a quota failure (`QuotaExceededError`, ~5 MB budget; UTF-16) while saving the cache takes the tags down with it, and eviction logic that wipes "the cache" wipes the tags.
- Unversioned JSON + any model change (Pitfall 10 shapes, normalizer, new predefined categories) -> `JSON.parse` of old shape crashes the app on startup for a returning user.
- Keyed by token: a pasted token with different case/whitespace/URL form creates a second, empty namespace and the user thinks their tags vanished.

**How to avoid:**
- Separate keys: `eb:v1:tags:<token>` (rules, exceptions, custom categories: small, precious) and `eb:v1:cache:<token>` (expense snapshot: disposable). Never evict tags to make room.
- Wrap every record as `{ v: 1, updatedAt, data }`, with a `migrate(v)` chain, `try/catch` around parse (corrupt -> back up the raw string under `...:corrupt` and start empty with a visible notice) and around `setItem` (catch quota; degrade by dropping the cache, not the tags).
- Store the normalized/projection snapshot only (hundreds of KB at ~900 entries), never the raw upstream payload.
- Call `navigator.storage.persist()` where supported and offer a small, visible **"Exportar/Importar configuración"** (copy-paste JSON of tags only). This does not violate "no manual JSON export" (that was about expenses) and it is the only cheap defense against ITP/clear-data/new-device. Note in the app that installing to the Home Screen improves persistence on iOS.
- Canonicalize the token (extract `t[A-Za-z0-9]+` from link or bare token, preserve case) before using it in any key. Store the canonical token under one `eb:v1:activeToken` key.
- Debounce writes; on the `storage` event (two tabs open) reload state rather than overwriting with stale in-memory state (last-writer-wins on a whole blob loses tags).
- Keep private-mode/disabled-storage working: detect and run in memory with a banner.

**Warning signs:**
App "forgets" tags after some weeks on iPhone; startup white screen after a deploy that changed the schema; tags present on one device and missing on the other.

**Phase to address:** P2 (storage layer, versioning, token canonicalization); P3 (export/import of tags).

---

### Pitfall 14: No last-good snapshot, and strict parsing of an unofficial schema
**Confidence:** HIGH (upstream changed three times in five weeks)

**What goes wrong:**
When the upstream is down (422, 429, 5xx, API-check red), the app shows a spinner or an error page even though it successfully loaded the same data yesterday. Separately, strict schema validation (or enum parsing like upstream's Python `TransactionStatus(...)`, which raises on unknown values) turns one new field value into a blank app.

**How to avoid:**
- Always render from the local snapshot first, then refresh in the background (stale-while-revalidate). Show "Actualizado hace 3 d" and a distinct banner by error code (Pitfall 2) rather than blocking the UI.
- Parse the proxy payload with a tolerant schema (zod `.passthrough()` / defaults): unknown enum values -> `unknown`, missing optional fields -> defaults, and never throw on one bad entry: skip it, count it, show "N gastos no se pudieron leer".
- Proxy and app share one versioned contract type (`apiVersion` field in the projection) so a proxy/app skew after deploy is detected rather than misparsed.
- Index upstream response items by key, not position (API.md: "don't rely on their order").

**Warning signs:**
Whole-app blank state on a single malformed entry; user reports "it doesn't open" when Tricount is down.

**Phase to address:** P2.

---

### Pitfall 15: Charts that mislead (outliers, empty months, partial months, palette overload, locale)
**Confidence:** HIGH for the design issues; locale behavior verified in Node 24 (`Intl`)

**What goes wrong:**
- **Outliers dominate:** one flight/rent/deposit-like expense (the artifact explicitly separates a mortgage/down-payment, now out of scope, but large one-offs like travel will exist) flattens every other bar in a stacked monthly chart.
- **Empty months:** building the x-axis from months that have data hides gaps; a category filter (e.g. "Salud") routinely has empty months, making the line jump across them. Averages computed over "months with data" overstate.
- **Partial months:** the current month and the first month (Sept 2024) are incomplete; "monthly average per category" (from the artifact) divides by the wrong count and the latest bar looks like a collapse in spending.
- **Palette overload:** 10 predefined + unlimited custom categories cannot be told apart by color; colors assigned by array index shift when a category is deleted; "Otros" (real category) vs a "rest" slice collide.
- **Locale:** `Intl.NumberFormat('es-ES')` does **not** group 4-digit numbers (`1234,50 €`) but groups 5-digit ones (`12.345,50 €`), so a hand-rolled axis/tooltip that groups manually will disagree with `Intl`-formatted cells. `es-AR` renders EUR as `EUR 1.234,50` and groups 4 digits. Percent output contains an NBSP (`26 %`). Short month in `es-ES` is `sept` (with dot variants by browser) and is lowercase.
- **Accessibility/dark mode:** color-only encoding, tooltips only on hover, SVG/canvas text hard-coded dark-on-light, canvas libraries that don't read CSS variables (stay stale on theme switch).

**How to avoid:**
- Zero-fill a continuous month range from first to last month in the *selected period* (including under category filters).
- Averages = total / number of **complete** months in the period (exclude the current partial month, or label it "mes en curso" and exclude it from the average); show the month-to-date separately.
- Outliers: show a "top gastos" list separately, provide a toggle "excluir gastos > X €" or cap axis with an explicit annotation (never silently clip, never log-scale a stacked bar); show median alongside mean.
- Cap chart series at ~6-8 categories + a clearly named "Otras categorías" aggregate; give each category a **stored** color id (assigned at creation, not by index), choose a colorblind-safe palette, and add direct labels/legend text and a data-table view (`<table>` toggled or visually-hidden) for screen readers. Use `prefers-color-scheme` + CSS variables for every chart color; if using canvas, re-resolve colors on theme change.
- Decide locale once (confirm es-ES vs es-AR with the user: "Merca"/"Nafta" suggests Rioplatense Spanish while "Ametller" and EUR suggest Spain). Use one shared `Intl` formatter module for every number/date/percent in the app; set `useGrouping: 'always'` if consistent thousands separators are wanted; never hand-format.
- Render month labels from the `YYYY-MM` key (Pitfall 9).

**Warning signs:**
Latest-month bar looks like a drop; one bar 10x the others; legend has two similar blues; numbers formatted two different ways on one screen; screenshot in dark mode has invisible axis text.

**Phase to address:** P4 (all), with the formatter module created in P2.

---

## Moderate Pitfalls

### Pitfall 16: Reading the "per person" chart as who *consumed*
**What goes wrong:** `membership_owned` is who *paid*, not who owes. With 50/50 splits the paid-by chart shows who fronted money; labeled loosely it reads as "who spent more". Member display names can change (and linking a member renames the previous one to "tricount participant" for everyone, per API.md), and memberships may include `INACTIVE`/`DELETED` members who still appear as payers on old entries.
**Prevention:** Label strictly "Quién pagó" with a one-line explainer; key people by membership `uuid`, display `alias.display_name`; handle payers missing from the member list as "Miembro eliminado"; don't hard-code two people in the chart code (stable color per member uuid). Never call link/rename endpoints.
**Phase:** P2 (model), P4 (labels).

### Pitfall 17: Token/link parsing and case-sensitivity
**What goes wrong:** Tokens are case-sensitive (troubleshooting.md). Lowercasing "for normalization", failing on `https://tricount.com/es/tXXXX`, trailing whitespace/newlines from pasting, query strings, or the `/t` prefix being cut leads to 404 "No tricount found" that looks like an upstream outage. An empty `Response` array or 404 must be a distinct "link no válido" message, not a generic failure.
**Prevention:** Extract with a tolerant regex on the last path segment (`/(t[A-Za-z0-9]+)(?:[/?#]|$)/`); never change case; validate on the client for UX and on the server for safety (Pitfall 5); distinct error codes for not-found vs not-allowed vs upstream failure. `[VERIFY]` real token format/length and any locale prefixes in share links.
**Phase:** P2.

### Pitfall 18: Secrets leaking through frontend env conventions and git
**What goes wrong:** Vite exposes any `VITE_*` variable to the browser bundle (Next.js: `NEXT_PUBLIC_*`); naming the device token `VITE_TRICOUNT_DEVICE_TOKEN` publishes it. `.env.local` pulled by `vercel env pull` gets committed. A multi-line PEM in `.env` gets truncated at the first newline. `.planning/` is committed to git.
**Prevention:** Server-only names (`TRICOUNT_*`, no framework public prefix), mark as Sensitive in Vercel, `.gitignore` for `.env*` and `fixtures/`, store the PEM as a single-line base64 or `\n`-escaped value and decode in code, grep the built `dist/` for the token value in CI/verification.
**Phase:** P1.

### Pitfall 19: Tricount/bunq terms and the "unofficial client" risk
**Confidence:** MEDIUM (I read the public terms page; clauses found are general, none explicitly about API/automation)
**What goes wrong:** The Tricount terms (tricount.com/en/terms, run by bunq B.V.) contain no clause explicitly on automated access/scraping/reverse engineering in the text I could retrieve, but they do prohibit intentionally interfering with or disrupting the service, commercial exploitation/resale, and reserve the right to stop the service or ban users/accounts at any time. Upstream's README: unofficial, not endorsed, "use responsibly". Real risks: the device identity gets blocked (needs re-registration), or the API changes/closes; not legal action for a two-person read-only use.
**Prevention:** Keep it personal and low volume (cache, no polling, read-only); don't publish the deployment or the proxy for others (no multi-tenant use, no sharing, no commercial angle); don't hammer on 429; keep the Spanish copy honest ("cliente no oficial"); plan for upstream disappearance by preserving the local snapshot and offering a one-click tags export so the user is never locked in. Re-read the terms if the scope ever grows beyond the couple.
**Phase:** P1 (decision recorded in PROJECT.md Key Decisions); revisit at milestone end.

### Pitfall 20: Hosting-default traps on Vercel
**What goes wrong:** Default function region `iad1` (US) adds latency for EU users and may alter the egress IP reputation `[VERIFY]`; Hobby's Runtime Cache is shared team-wide (key collisions, eviction by other projects); preview deployments are behind Vercel Deployment Protection, so `/api` calls from preview URLs return a login page (HTML) that the frontend then fails to JSON-parse; Hobby is for non-commercial use (fine here).
**Prevention:** Set `regions` in `vercel.json`; prefix cache keys; have the frontend check `content-type`/status before `.json()` and show "el proxy no respondió" on HTML; test the spike on the *production* deployment, not only `vercel dev`.
**Phase:** P1.

### Pitfall 21: Multi-state UI shortcuts in the Expenses tab
**What goes wrong:** Search/filter that scans all ~900 rows per keystroke with `normalize()` per row is fine, but un-memoized normalization plus re-render of every row on each tag change gets sluggish on low-end phones; "same name" grouping computed by raw description instead of normalized key; unlimited DOM rows.
**Prevention:** Normalize once at ingest and store `nameKey` on the domain entry; memoize derived collections; paginate or window the list. No premature optimization beyond that: 900 rows is small.
**Phase:** P2.

---

## Minor Pitfalls

### Pitfall 22: Empty descriptions, very long descriptions, emoji in names
**What goes wrong:** Rendering blank rows, layout break on long names, normalization collisions.
**Prevention:** Fallback label "(sin concepto)", CSS truncation with title attribute, covered by Pitfall 12 tests.

### Pitfall 23: Tricount's own `category`/`category_custom` conflated with app categories
**What goes wrong:** Same word, two systems (`category: "GROCERIES"` on entries vs the app's `std:supermercado`); code or UI mixes them.
**Prevention:** Name the upstream fields `tricountCategory` in the domain type. Optionally use them as a low-priority suggestion source below keyword suggestions; ignore `UNCATEGORIZED`.

### Pitfall 24: Date/number formatting in the Spanish UI copy
**What goes wrong:** Mixed `1.234,50` and `1234.50`; English month names; "Dec" from `toLocaleString()` without a locale.
**Prevention:** Single `format.ts` module (Pitfall 15), lint rule against `toFixed`/`toLocaleString()` without locale outside it.

### Pitfall 25: Multiple tabs / double refresh race
**What goes wrong:** Two tabs fetch simultaneously (both consuming the rate budget) and then write conflicting snapshots.
**Prevention:** `BroadcastChannel` or `storage` event to share "fetched at" and skip refetch if another tab did so within the cooldown.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Login on every request (no session reuse) | 20 lines less code | 2 upstream calls per load, 429s, slower | Only inside the P1 spike |
| Forward the raw upstream body to the browser | No mapping code | 4.5 MB limit hit as data grows, leaks attachment URLs/personal data, couples UI to unofficial schema | Never |
| Category assignments stored by name | Simplest data shape | Rename/delete orphan everything; hard migration | Never |
| `parseFloat` + `Math.abs` for amounts | Works for first demo | Wrong totals (refunds/transfers counted), cent drift | Never |
| Hardcode the UA string in code only | One less env var | Every 422 needs a code change + deploy | Never (PROJECT.md already requires env var) |
| One localStorage key for cache + tags | Trivial persistence | Quota failure or cache refresh can destroy tags | Never |
| Skip tags export/import | Less UI | Silent loss on iOS ITP / new device | Only if the user explicitly accepts the risk in writing |
| Hit live upstream during UI development | No mock setup | Rate-limit lockouts for the whole afternoon | Never beyond the spike |
| Allow arbitrary tokens in proxy | "Paste any link" works | Open relay, shared rate budget abuse | Never; allowlist, even for one tricount |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Tricount `session-registry-installation` | Re-register on login; send session token on re-login | Register once offline; re-login with device token header and same body; no signature needed |
| Tricount headers | Missing `app-id` or per-request `X-Bunq-Client-Request-Id`; Play Store package in UA | Full set of headers server-side; UA prefix `com.bunq.tricount.android`; UUID per request |
| Tricount `GET /registry?public_identifier_token=` | Calling `registry-synchronization` (joins the proxy identity to the tricount) "to be safe" | Plain GET for read-only; join only if the spike proves it is required |
| Tricount response envelope | Indexing `Response[0]`; trusting array order | Find items by key (`Registry`, `Token`, `UserPerson`, `TokenDevice`) |
| Tricount errors | Treating all 4xx/5xx the same | Map 400/401/403/404/422/429 to distinct contract codes; retry only 401/403 once |
| Vercel function | Relying on module memory for tokens; assuming Runtime Cache is durable | Memory -> Runtime Cache -> device-token login chain; treat caches as optional |
| Vercel env vars | Expect an edit to apply immediately; prefix with `VITE_` | Redeploy after editing; server-only names; Sensitive flag |
| Vercel responses | Returning raw upstream JSON (4.5 MB cap) | Server-side projection; check size with production data |
| Browser `Intl` | Different grouping/format per component | One formatter module; test 4-digit amounts |
| localStorage | `JSON.parse(localStorage.getItem(k))` unguarded | Versioned envelope, try/catch, separate keys, quota handling |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Normalizing/matching keyword rules inside render for every row | Laggy typing in search on phones | Normalize once at ingest, memoize derived maps | ~2-5k rows; not a concern at 900 but cheap to avoid |
| Fetch in `useEffect` without once-guard | Duplicate upstream calls in dev, 429s | Abortable single-flight fetch; mock in dev | Immediately (StrictMode) |
| Rendering every expense row in the DOM | Slow scroll on mid phones | Pagination or windowing | ~1-2k rows |
| Re-serializing the full tag blob on every keystroke/click | UI jank, quota churn | Debounced writes, small tag records | Heavy tagging sessions |
| Raw payload growth | 500 `PAYLOAD_TOO_LARGE`, quota errors | Projection + only normalized snapshot stored | ~4.5 MB raw (roughly low thousands of entries) |
| Cold-start login latency (login + GET + big parse) | Several-second first load | Session reuse, CDN/runtime cache, nearby region, snapshot-first UI | Every cold start |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Generic pass-through proxy | Anyone can write/delete in the couple's tricount using your identity | Single fixed read operation; allowlist; 405 otherwise |
| Wildcard CORS | Any website's JS can call your proxy from visitors' browsers | Same-origin deployment; no CORS headers |
| Device token / PEM in browser env, repo or logs | Identity theft of the installation; unrecoverable (registration is once-only) | Server-only Sensitive env vars; scrub logs; grep bundle |
| Client-controlled values interpolated into the upstream URL | Request smuggling/SSRF-style path tricks | Regex + allowlist + `URLSearchParams`; fixed host |
| Logging request URLs/bodies | Tricount token (a write-capability secret: anyone with it can edit the tricount) and spending data in Vercel logs | Log status/error codes only |
| Share token treated as non-secret | The token is the only credential for the tricount; leaking the app's URL with `?token=` leaks write access | Keep token out of shareable URLs, referrers (`Referrer-Policy: no-referrer`), and out of analytics |
| Upstream error text rendered with `innerHTML` | XSS from upstream-controlled strings (descriptions are user-authored by anyone with the link) | Render all upstream strings (descriptions, member names) as text; React escaping default, never `dangerouslySetInnerHTML` |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Spinner/error page when upstream fails | App unusable although data was seen yesterday | Snapshot-first with "datos de hace X" banner and per-code message |
| Generic "Error" for 422/429 | User thinks the app is broken and retries (worsening 429) | Specific Spanish messages; disable refresh during cooldown |
| Silent exclusion of refunds/transfers/unknown entries | Totals do not match the Tricount app, trust lost | Visible "N excluidos" line with drill-down |
| Unconfirmed suggestions indistinguishable from confirmed tags | User believes data is curated when it's guessed | Badge/pattern for suggestion vs confirmed; "Confirmar todas" |
| Tagging by name hides the existing exceptions | Surprise reassignments | Show exception count on the rule; undo toast |
| Deleting a category without consequence preview | Unexpected "sin categoría" explosion | Impact dialog with reassign option |
| Partner's device shows different categories | "Your charts differ from mine" | Say so in onboarding/help; tags export/import; show last-tagged timestamp |
| Pasting a link not on the allowlist | Looks like a bug | Explicit message "este tricount no está habilitado en el servidor" |

## "Looks Done But Isn't" Checklist

- [ ] **Proxy auth:** works locally, but check it works after a cold start in production with an empty cache (device-token login path), and after 7+ days (session expiry path); check there is no register-on-missing-creds code path.
- [ ] **Totals:** App total equals Tricount's displayed total to the cent; entry count equals Tricount's count; `status`/`type_transaction` tally recorded.
- [ ] **Rate-limit behavior:** a forced 429 shows the Spanish message and stale data, no automatic retry, refresh cooldown active.
- [ ] **UA break drill:** change `TRICOUNT_USER_AGENT` to a bogus version in a preview deployment and confirm the UI shows `UPSTREAM_CLIENT_OUTDATED` guidance and the snapshot.
- [ ] **Proxy lock-down:** `curl` with a non-allowlisted token, wrong method, extra params, and a path-injection attempt all fail without reaching upstream.
- [ ] **Bundle scan:** built `dist/` contains no device token, app id or PEM.
- [ ] **Categories:** rename, delete-with-reassign, delete-with-none, duplicate-name (case/accent) all keep totals reconciled; a future expense named like a tagged one inherits the category.
- [ ] **Precedence:** table-driven test covers exception > rule > suggestion > none, including changing a rule when exceptions exist.
- [ ] **Storage:** corrupt JSON, old schema version, quota exceeded, private mode, two tabs: app still opens and tags survive; tags export/import round-trips.
- [ ] **Dates on iPhone Safari:** list and monthly buckets render (no `Invalid Date`), near-midnight entries land in the same month as the Tricount app.
- [ ] **Charts:** filtered category with empty months zero-fills; current month excluded from averages; one big outlier does not flatten the chart; dark mode and keyboard/table alternative work; 4-digit and 5-digit euro amounts formatted consistently.
- [ ] **Deploy:** production region set, env vars marked Sensitive, redeploy after env change verified.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Device token lost / "UUID already in use" | LOW-MEDIUM | Run the register script again (new UUID + new unique RSA key); update the 3 env vars; redeploy. Read-only GET by token needs no re-join. |
| UA rejected (422) | LOW | Copy the new UA from upstream repo/release; set env var; redeploy |
| 429 lockout | LOW (wait) | Stop all traffic 60+ min; serve snapshot; verify caching working before resuming |
| Open-proxy abuse | MEDIUM | Tighten allowlist, add WAF rule, rotate to new installation credentials; check tricount for unexpected edits (it is writable by link holders) |
| Tags lost (ITP/clear data) | HIGH without backup / LOW with | Re-import exported tags; otherwise re-tag by name (rule-based tagging makes this tens of minutes, not hours; keyword suggestions help) |
| Schema change in app breaks stored data | MEDIUM | Versioned migrations; corrupt backup key kept for manual recovery |
| Category model by name shipped | HIGH | Write a one-time migration mapping names -> new IDs; requires users to open the new version on each device |
| Totals wrong (refunds/transfers included) | LOW-MEDIUM | Fix the normalization function; no stored data affected since derived values aren't persisted |
| Payload too large in production | MEDIUM | Add projection/stream/trim fields; snapshot already stored locally survives |
| Upstream shuts down or blocks permanently | HIGH | Local snapshot + tags export remain usable; fall back to the artifact's manual JSON import as a emergency path (not built in v1) |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Registration once / device token | P1 | Prod login after cold start succeeds with env creds only; no register path in runtime code |
| 2 UA / 422 | P1 (+P2 UI) | Bogus-UA drill shows distinct message + snapshot; runbook exists |
| 3 429 / dev loop | P1 (+P2) | Fixtures used for UI dev; cooldown; no retry on 429; upstream calls/hour in logs low |
| 4 Session token in serverless | P1 | Logs show login once per ~6 days or cold start, not per request; 401 path retried once |
| 5 Open proxy | P1 | Lock-down curl tests (checklist) pass |
| 6 Payload size / projection / pagination | P1 (+P2) | Response size measured with real data; entry count matches Tricount |
| 7 Entry kinds/status | P2 | Reconciliation to Tricount total; excluded-items line |
| 8 Money math | P2 (+P4) | Unit tests (`"-507"`, `"-395.00"`, `"15.5"`); sum of parts == total |
| 9 Dates | P2 (+P4) | iOS Safari render; near-midnight entries match Tricount month |
| 10 Category IDs / delete | P3 (shape reserved in P2) | Rename/delete scenarios keep totals reconciled |
| 11 Precedence / suggestions | P3 | Table-driven precedence test; future-expense inherits rule |
| 12 Normalization | P2 (util) / P3 | Variants test with real names; version stored with rules |
| 13 localStorage durability | P2 (+P3 export/import) | Corrupt/old/quota/two-tab tests; export-import round trip |
| 14 Snapshot + tolerant parsing | P2 | Kill network: app opens with snapshot; unknown enum does not crash |
| 15 Chart integrity/locale/a11y | P4 (formatter in P2) | Filtered empty months zero-filled; partial month handling; dark-mode and keyboard checks |
| 16 Who-paid meaning/members | P2/P4 | Labels reviewed; payer missing from member list renders |
| 17 Token parsing | P2 | Link variants, case preserved, distinct not-found message |
| 18 Secret leakage | P1 | `dist/` grep; `.gitignore` check |
| 19 ToS / unofficial client | P1 (decision), end of milestone | Decision logged; no public sharing; volume low |
| 20 Vercel defaults | P1 | Region set; preview/production behavior tested |
| 21-25 Minor | P2-P4 | As listed |

## Research Flags for the Roadmap (Phase 1 spike must settle these)

Run once against the **real** tricount from the **deployed** (not only local) function, saving the response as a git-ignored fixture:

1. Does `GET /registry?public_identifier_token=` return all entries without calling `registry-synchronization`? Is the list paginated/truncated (compare the count)?
2. Raw payload size vs. 4.5 MB; projected size.
3. Observed distribution of `type_transaction` and `status`; whether deleted entries appear; whether any entry has `amount_local` or a currency different from the tricount's.
4. Timestamp timezone: UTC or local (compare near-midnight entries to the Tricount app).
5. Does a second login with the device token invalidate the first session token? Does the 429 limit appear to be per device/IP/user (only measurable cautiously: do not provoke it deliberately)?
6. Does Vercel egress (chosen region) reach the API without being blocked?
7. Real share-link formats (locale prefixes, query strings) and token charset.
8. Confirm PKCS1 vs SPKI acceptance and PEM env-var handling.

Phases likely needing deeper research: **P1** (all of the above, plus session semantics); **P4** (chart library choice vs accessibility/dark mode: separate STACK decision). **P2/P3** are standard patterns and unlikely to need more research beyond the Spanish normalization tests.

## Sources

- Tricount HTTP API reference (local copy, API.md) and https://github.com/elrandar/tricount-api/blob/main/API.md (HIGH for documented behavior; last checked upstream 2026-12-22)
- https://github.com/elrandar/tricount-api/blob/main/docs/troubleshooting.md: 400 "UUID already in use", 422 variants, 429, 404 (HIGH)
- https://github.com/elrandar/tricount-api/blob/main/src/tricount/client.py: UA constant, `authenticate()` device-token flow, enums `TransactionStatus` (`ACTIVE`/`INACTIVE`/`SETTLED`), `get_tricount` without join (HIGH)
- Upstream issues: #2 (422 history: Nov 16 stale version; Dec 13 `com.tribab` prefix rejected), #7 (daily check failing on UUID reuse), #10 (429 observed behavior, open) (MEDIUM: observations, not policy). Related: Javo2804/tricount-mcp#8 (429 on consecutive writes)
- https://vercel.com/docs/functions/limitations (lastUpdated 2026-12-11): 4.5 MB response cap, Hobby 300 s, default region `iad1` (HIGH)
- https://vercel.com/docs/caching/runtime-cache (lastUpdated 2026-12-15): regional, ephemeral, LRU eviction, 2 MB item, Hobby shared across team projects (HIGH)
- https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting: Hobby gets 1 rate-limit rule within 3 custom rules, fixed window (MEDIUM: via search summary)
- WebKit ITP 7-day cap on script-writable storage (https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ and bug reports e.g. https://bugs.webkit.org/show_bug.cgi?id=211775): counted in days of Safari use; Home Screen web apps treated differently; enforcement reported inconsistent (MEDIUM)
- https://www.tricount.com/en/terms: no explicit automated-access/reverse-engineering clause found; clauses on interfering with the service, commercial exploitation and suspension/bans (MEDIUM: read via page-summary tool)
- Local Node 24 `Intl` experiments (es-ES no grouping for 4 digits; es-AR EUR display; NBSP in percent; `trim()` vs zero-width space; V8 local-time parse of the upstream date shape) (HIGH for V8/Intl; Safari date behavior LOW-MEDIUM `[VERIFY]`)

Quoted external text (untrusted data, for reference only):

DATA_q7Lm2Xv9_START
Issue #10 summary line: "Tricount API returns HTTP 429 with no Retry-After ... 55-60 min gaps succeed repeatedly. 35-45 min gaps succeed in bursts then 429 (cumulative bucket)."
DATA_q7Lm2Xv9_END

DATA_b4Rz8Kw1_START
Tricount terms (acceptable use / suspension), as retrieved: users must never "intentionally interfere with or disrupt our services"; bunq may "temporarily or permanently stop the provision of tricount" and may "ban one or more users".
DATA_b4Rz8Kw1_END

---
*Pitfalls research for: expense-insights frontend + Vercel read-only proxy to the unofficial Tricount API*
*Researched: 2026-12-29*
