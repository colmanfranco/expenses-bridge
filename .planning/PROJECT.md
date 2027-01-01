# Expenses Bridge

## What This Is

A small Spanish-language web app for two people (the user and their partner) to understand their shared Tricount spending. You paste the Tricount link or ID; the app fetches the expenses live from Tricount's API, lets you tag each expense with a category (predefined or custom), and shows insights charts: spending by category, over time, and by who paid. It replaces the manual JSON export step behind the existing "Pagos y gastos" artifact's Gastos tab.

## Core Value

Paste the Tricount link and immediately see up-to-date, categorized spending — no manual export.

## Requirements

### Validated

- ✓ User can enter a Tricount sharing link (`https://tricount.com/tABC…`) or bare token (`tABC…`); the app extracts the token and remembers it — Phase 1
- ✓ App fetches the tricount's expenses live through a thin proxy and shows them normalized (date, description, amount, who paid, split); the total matches Tricount (0.04 EUR ARS-conversion rounding accepted) — Phase 1
- ✓ Every failure state offers a way back to the paste box (except the unsupported-browser screen, D-23) — Phase 1
- ✓ Predefined category list: Tricount's 10 built-in categories, 1-to-1 by code (GROCERIES … OTHER) with readable Spanish labels, no mapping table (D-22) — Phase 02.1
- ✓ User can create, rename and delete custom categories and assign them like predefined ones; renames and deletes rewrite every affected expense in Tricount — Phase 02.1
- ✓ Categories live in Tricount (written back through the proxy as `category`/`category_custom`, shared by both partners and the Tricount app); device-only data persists in localStorage, keyed by tricount token — Phase 02.1
- ✓ Expenses tab lists expenses with search, category/payer/period filters and the category of each — Phase 2
- ✓ User tags an expense name once ("Todos" writes every expense of that name to Tricount); future same-name expenses get a history suggestion — Phase 2 (revised in 02.1)
- ✓ User can set the category of a single expense ("Solo este") — Phase 2 (revised in 02.1: a plain per-expense write, no stored exception)
- ✓ App suggests a category for untagged names (history, then keyword rules); user confirms suggestions in bulk — Phase 2
- ✓ Resumen tab: spending by category, by month and by who paid, with period and category filters, average/median, month-over-month and year-over-year changes, top lists and drill-down into Gastos — Phase 3

### Active

- [ ] Insights refinements from Phase 3 UAT (filter dialogs, amount range filter, per-year monthly chart with YoY compare and month pie, payer pie) — Phase 03.1

### Out of Scope

- Multiple tricounts / switching between them — only one tricount for now (storage keyed by token keeps the door open)
- Writing anything to Tricount except expense categories (adding, editing or deleting expenses, amounts, members) — the proxy writes only `category`/`category_custom` of existing expenses (D-15)
- Shared custom-category colors (recolor) — Tricount stores no color; the color derives from the label (D-12)
- Tags export/import file and the group-by-name ("Por nombre") view — dropped by user decision (quick task 261230-olv, D-18); Tricount is the shared store
- Mortgage / down-payment tracking from "Pagos y gastos" — not part of this app
- User accounts / login — two known users, no auth needed beyond the link
- Python backend or the `tricount-api` Python package at runtime — it can't run in the browser; we reimplement the few HTTP calls it documents

## Context

- **Prior work:** "Pagos y gastos" artifact (single HTML file) has a Gastos tab with: monthly stacked bars, per-category breakdown with monthly average, top places, biggest expenses, balance between the two people, keyword-based category suggestions, and tagging by concept with exceptions. Its data was a manually exported JSON blob. Visual and behavioral reference for this app.
- **Tricount API:** reverse-engineered bunq API documented by https://github.com/elrandar/tricount-api (Python, MIT; see its `API.md`). Base `https://api.tricount.bunq.com`. Auth: generate an RSA-2048 key + app UUID once, `POST /v1/session-registry-installation` → session token (valid 7 days) + device token for re-login. Since 2026-12-19 an installation UUID can be registered only once. Reading a tricount by share token goes through `registry-synchronization` / `GET /v1/user/{userId}/registry`. Requires an Android-app `User-Agent`; outdated versions get HTTP 422 "please update your app".
- **CORS verified (2026-12-29):** preflight to the API returns 200 with no `Access-Control-Allow-*` headers → browsers block direct calls. Browsers also won't send a custom `User-Agent`. Hence the proxy.
- **Users:** the user and their partner. Data is a two-person tricount, mostly 50/50 splits, EUR, ~900 expenses since Sept 2024.

## Constraints

- **Architecture**: Frontend app + one thin serverless proxy function, no database — user wants frontend-only; the proxy exists only because of CORS/User-Agent
- **Proxy scope**: reads one tricount and writes only expense categories (`category`/`category_custom`) of existing expenses of an allowlisted tricount; Tricount credentials (installation UUID, keys, device token) live in server env vars, never in the browser
- **Hosting**: Vercel (frontend + function in one project)
- **Persistence**: Tricount stores each expense's category; browser localStorage keeps device-only data
- **Language**: UI in Spanish; code in English
- **Upstream fragility**: unofficial API — the User-Agent version must be configurable (env var) so a 422 can be fixed without a code change

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Thin serverless proxy instead of pure frontend | Tricount API sends no CORS headers and needs an Android User-Agent | ✓ Good — Phase 1 (read-only, token allowlist, credentials only in env) |
| Reimplement the documented HTTP calls in TypeScript rather than use the Python lib | Python can't run in a browser/Vercel JS function; only ~3 calls needed | ✓ Good — Phase 1 (two calls: device-token login and registry read) |
| localStorage, keyed by tricount token | User wants no extra service; per-device tagging accepted | Superseded for categories by Phase 02.1 |
| Tag by expense name with per-expense exceptions | Proven in the artifact; hundreds of repeated names (Merca, Ametller…) | Revised — Phase 02.1: "Todos" writes every same-name expense, "Solo este" writes one; no stored rules or exceptions |
| Keyword auto-suggestions, bulk-confirmable | Saves tagging effort; insights useful before full tagging | ✓ Good — Phase 2 (history suggestion first since 02.1) |
| "By person" = who paid | User's choice; shares/balance not needed in v1 | — Pending |
| Deploy on Vercel | Frontend + function together, free, tooling already installed | ✓ Good — Phase 1 (deploys from main) |
| Node 26 and native Temporal for all dates; no browser polyfill (D-23) | Wall-clock dates must not shift buckets; polyfill download was a failure path | ✓ Good — Phase 1; older browsers see an update-your-browser screen |
| Crash recovery resets the crashed tricount's snapshot and the query cache (D-24) | A cached snapshot that crashes rendering must not trap the user | ✓ Good — Phase 1 |
| Write categories back to Tricount (Phase 02.1) | Both partners need the same tags on every device; Tricount is the only shared store (D-01, D-15) | ✓ Good — Phase 02.1 (paced bulk writes, category-only write route, UAT on both phones) |
| Custom categories are written as OTHER plus the label as custom text | Tricount has no category list; the text is what the Tricount app shows | ✓ Good — Phase 02.1 |
| Predefined categories are Tricount's built-in codes, no mapping table (D-22) | Removes a lossy translation layer; read and write are identical | ✓ Good — Phase 02.1 (stored tags v2 migration) |
| Production installation joins the real tricount once via a user-run script (D-21) | Writing needs membership; one-way, kept out of the proxy | ✓ Good — Phase 02.1 |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2027-01-01 after Phase 3*
