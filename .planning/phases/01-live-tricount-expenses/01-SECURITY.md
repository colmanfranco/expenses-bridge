---
phase: "01"
slug: "live-tricount-expenses"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
block_on: high
created: "2026-12-30"
---

# Phase 01 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register built from the `<threat_model>` blocks of 01-01-PLAN.md … 01-09-PLAN.md (46 rows) and verified against the code at L1 (grep + git + test run) by gsd-security-auditor on 2026-12-30.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser → `/api/tricount` proxy | Any visitor can call the deployed function | Share token (bearer-like secret for a tricount); slim snapshot JSON back |
| Proxy → `api.tricount.bunq.com` | Unofficial upstream API, read-only use | Installation app id + device token (secrets), session token, raw registry |
| Vercel env → function | Credentials injected at runtime | `TRICOUNT_APP_ID`, `TRICOUNT_DEVICE_TOKEN`, `TRICOUNT_ALLOWED_TOKENS` (Secret), `TRICOUNT_USER_AGENT` (Config) |
| Developer machine `.private/` → public repo | Local credentials and real captures must never be committed or bundled | Credentials files, raw registry capture, snapshot |
| Browser `localStorage` | Remembered token and cached snapshot persist on the device | `activeToken`, `eb:snap:*` slim snapshots |
| npm registry → build | Third-party code shipped to the browser and run at build time | Packages pinned in `package.json` / `package-lock.json` |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-01-05 (01-01) | Information disclosure | .gitignore | high | mitigate | `.gitignore:5-8` ignores `.private/`, `.env`, `.env.*`, `*.local`; no sensitive path in git history | closed |
| T-01-07 (01-01) | Tampering | lockfile hosts | medium | mitigate | `.npmrc` pins registry.npmjs.org; every lockfile `resolved` URL on npmjs.org with integrity | closed |
| T-01-31 (01-01) | Information disclosure | git commit of sensitive file | high | mitigate | D-14 `check:staged` pre-commit hook installed; refuses `.private/`, `.env*`, creds and capture names | closed |
| T-01-SC (01-01) | Tampering | npm installs | high | mitigate | Legitimacy gate approved (01-01-SUMMARY); exact pins; lockfile v3 integrity | closed |
| T-01-01 (01-02) | Elevation of privilege | handler open relay | high | mitigate | Allowlist checked before any upstream call (`server/handler.ts:131-134`); empty allowlist → 500; tests assert 0 upstream calls | closed |
| T-01-02 (01-02) | Tampering | upstream write endpoints | high | mitigate | Fixed host, only login POST + registry GET; non-GET → 405; no rewrites; `gate.test.ts` | closed |
| T-01-03 (01-02) | Tampering | token → upstream URL | medium | mitigate | Single `token` param + `isValidToken` regex; URLSearchParams; encoded/dot-segment cases → 400 | closed |
| T-01-04 (01-02) | Information disclosure | responses / logs | high | mitigate | zod projection strips unknown keys; error bodies `{error:{code}}`; logs `{code, upstreamStatus}` | closed |
| T-01-06 (01-02) | Information disclosure | Vite bundle | high | mitigate | No `VITE_`/`import.meta.env`/credential names in `src/`; `check:bundle` clean | closed |
| T-01-08 (01-02) | Tampering | React text rendering | medium | mitigate | No `dangerouslySetInnerHTML`/`innerHTML`/`eval`; rows render text nodes | closed |
| T-01-SC (01-02) | Tampering | npm installs | high | mitigate | No dependency change in 01-02 | closed |
| T-01-28 (01-03) | Information disclosure | Vite dev API live mode | medium | mitigate | `apply:'serve'`; dev creds only with `TRICOUNT_LIVE=1`; `server.fs.deny` adds `**/.private/**`; `devApi.test.ts` | closed |
| T-01-29 (01-03) | Elevation of privilege | gate regression | high | mitigate | `gate.test.ts` (26) + `tests/api/tricount.test.ts` (3) assert zero upstream calls; passing | closed |
| T-01-30 (01-03) | Information disclosure | committed fixtures | medium | mitigate | Fabricated fixtures only (`@example.invalid`, `tSYNTH12345`); `.private`/`.env*` untracked | closed |
| T-01-SC (01-03) | Tampering | npm installs | high | mitigate | No dependency change in 01-03 | closed |
| T-01-09 (01-04) | Information disclosure | register.ts output | high | mitigate | Logs path, variable names and response keys only; `pipeline.test.ts` asserts no secrets in logs | closed |
| T-01-10 (01-04) | Denial of service (lockout) | one-way registration | high | mitigate | `'wx'` + `0o600`, PENDING marker before POST, refuses existing file; public key only | closed |
| T-01-11 (01-04) | Information disclosure | capture.ts outputs | high | mitigate | `0o700` dir / `0o600` files under `.private`; pointers/attachments redacted. Residual: 01-REVIEW IN-02 | closed |
| T-01-12 (01-04) | Denial of service | upstream budget | medium | mitigate | Single-flight login, session reuse, 30 s cache with in-flight de-dup; no retry on 429 | closed |
| T-01-13 (01-04) | Spoofing | session token | medium | mitigate | Token held in a closure only; one refresh then 502 | closed |
| T-01-14 (01-04) | Information disclosure | smoke / check-bundle | medium | mitigate | Smoke reads only `TRICOUNT_ALLOWED_TOKENS`, logs status/code/counts; check-bundle prints labels | closed |
| T-01-15 (01-04) | Information disclosure | handler logs | medium | mitigate | Single console call in server code, no secrets; `proxy.test.ts` leak checks | closed |
| T-01-SC (01-04) | Tampering | npm installs | high | mitigate | Only `scripts` changed in `package.json`; lockfile unchanged | closed |
| T-01-16 (01-05) | Information disclosure | Vercel env vars | high | mitigate | No client-exposed prefix (src grep + bundle scan); README documents Secret type; Vercel-side settings rest on the 01-05 human-action record | closed |
| T-01-17 (01-05) | Information disclosure | Vercel request logs | low | accept | See Accepted Risks AR-01 | closed |
| T-01-18 (01-05) | Information disclosure | SPIKE / README | high | mitigate | `check-bundle --secrets-only` clean on README, 01-SPIKE and all tracked files; no amounts in 01-SPIKE | closed |
| T-01-19 (01-05) | Information disclosure | executor session | high | mitigate | Smoke never logs the token (`tools.test.ts`); executor conduct recorded in 01-05-SUMMARY | closed |
| T-01-20 (01-05) | Denial of service | spike rate budget | low | accept | See Accepted Risks AR-02 | closed |
| T-01-SC (01-05) | Tampering | npm installs | high | mitigate | No dependency change in 01-05 | closed |
| T-01-21 (01-06) | Information disclosure | localStorage | high | mitigate | Persists `activeToken` + schema-bound slim snapshot only | closed |
| T-01-22 (01-06) | Tampering | corrupt `eb:snap` | low | mitigate | Entries failing JSON/zod are removed (`snapshotCache.ts:31-42`) | closed |
| T-01-23 (01-06) | Repudiation | stale data | medium | mitigate | Stale banner with reason and age; tests | closed |
| T-01-24 (01-06) | Denial of service | refresh storms | medium | mitigate | No auto retry/refetch; 30 s header cooldown; proxy cache. Residual: see notes | closed |
| T-01-SC (01-06) | Tampering | npm installs | high | mitigate | No dependency change in 01-06 | closed |
| T-01-25 (01-07) | Tampering | ExpenseRow XSS | medium | mitigate | Same as T-01-08 | closed |
| T-01-26 (01-07) | Repudiation | totals | medium | mitigate | Counting policy decision in 01-SPIKE; `reconcile.real.test.ts` 4/4; exclusions carry reasons. Residual: WR-04, WR-05 | closed |
| T-01-27 (01-07) | Information disclosure | SPIKE decision note | medium | mitigate | No amounts in 01-SPIKE; secrets scan clean; real-data test skips without `.private` | closed |
| T-01-SC (01-07) | Tampering | npm installs | high | mitigate | Audit found 01-07 installed packages without the legitimacy gate. Closed 2026-12-30: `temporal-polyfill`, `temporal-spec`, `temporal-utils` **removed** (quick task 261230-j2e, D-23, commit 2885146); `@types/node` 26.6.12 and `undici-types` 8.9.0 (dev-only types) passed a legitimacy check (official repos DefinitelyTyped / nodejs-undici, 681M / 551M weekly downloads, no install scripts, not deprecated, lockfile integrity equals registry) | closed |
| T-01-32 (01-08) | Tampering | persisted activeToken | low | mitigate | Persist `merge` keeps the token only if `isValidToken` passes; tests | closed |
| T-01-33 (01-08) | Denial of service | blocked / full storage | medium | mitigate | `browserStorage` port wraps every call in try/catch; only storage user in `src/`; tests | closed |
| T-01-34 (01-08) | Denial of service | permanently failing token | medium | mitigate | Error screen has Cambiar sharing the header's handler; test | closed |
| T-01-SC (01-08) | Tampering | npm installs | high | mitigate | No dependency change in 01-08 | closed |
| T-01-35 (01-09) | Denial of service | polyfill chunk load | medium | mitigate | Superseded by D-23: no polyfill chunk exists; a browser without native Temporal gets a fixed Spanish unsupported-browser screen (`src/main.tsx`, `main.dom.test.tsx`) | closed |
| T-01-36 (01-09) | Denial of service | render error | medium | mitigate | `AppErrorBoundary` wraps App; Volver al inicio clears the remembered token. Residual: 01-REVIEW-GAPS WR-01 | closed |
| T-01-37 (01-09) | Information disclosure | fallback screens | low | mitigate | No error logging or error text; fixed copy only | closed |
| T-01-SC (01-09) | Tampering | npm installs | high | mitigate | `package.json`/lockfile unchanged since d7b2c09 in 01-09 | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

**Residual notes (not open threats; the declared L1 mitigation is present):**
- T-01-11: `capture` prints up to 4 near-midnight rows (date + amount) to the local console; `--creds` accepts the production file and `--out` can write outside `.private/` (01-REVIEW IN-02).
- T-01-24: the no-data screen's Actualizar and re-submitting the same token have no 30 s cooldown; the proxy does not cache failures, so after a 429 each click reaches Tricount once.
- T-01-26: 01-REVIEW WR-05 (unrecognised upstream items are neither counted nor dropped) and WR-04 (the "sí cuenta" warning also counts rows that don't count) remain open.
- T-01-36: 01-REVIEW-GAPS WR-01 — a crash caused by a stored snapshot recurs if the same token is pasted again; the user can always get back to the paste box. Pending user decision.

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-01-17 (01-05) | Vercel request logs may record the `token` query parameter. Low severity: the allowlist is the gate (`server/handler.ts:132-134`), so a leaked token only reads a tricount already readable by its share link, and logs are visible only to the project owner. | Plan 01-05 threat model (risk-accepted at plan time) | 2026-12-30 |
| AR-02 | T-01-20 (01-05) | The one-time spike capture spends a small part of the upstream rate budget. `capture.ts` does one login and one GET with no retry; `smoke.ts` does two reads. | Plan 01-05 threat model (risk-accepted at plan time) | 2026-12-30 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-30 | 46 | 45 | 1 | gsd-security-auditor (T-01-SC of 01-07 open: unvetted installs) |
| 2026-12-30 | 46 | 46 | 0 | orchestrator: T-01-SC (01-07) closed by removing temporal-polyfill (D-23, user decision) and a legitimacy check of the remaining type packages |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-30
