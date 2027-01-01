---
phase: "03"
slug: "spending-insights"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2027-01-01"
---

# Phase 03 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Tricount snapshot → Resumen DOM/SVG/aria-label | expense, payer and category names are untrusted text typed in Tricount | untrusted text |
| npm registry → bundle | recharts and react-is enter the browser bundle | third-party code |
| ledger rows → derived figures | amounts and dates from the snapshot; zero denominators possible | untrusted numbers |
| system color scheme → CSS | OS scheme preference, read by CSS alone | non-sensitive preference |
| date inputs and category select → filters | user-chosen values drive every figure | user input |
| Resumen tap → Gastos filters | category ids, dates and names cross tabs as filter state | local state |
| category totals → inline styles | numbers derived from amounts reach a `style` width | numbers |
| Resumen note → review confirm → proxy write | only write path, through the existing category-only proxy route | category writes |
| build output `dist/` → public | bundle must hold no credential, upstream marker or allowlisted token | secrets (must be absent) |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-03-01 | Tampering | MonthlyCard SVG, `aria-label` | medium | mitigate | No `dangerouslySetInnerHTML`/`innerHTML` in `src`; `dataKey={\`c${index}\`}` (MonthlyCard.tsx:218) | closed |
| T-03-02 | Tampering | `data-cat` / class names | low | mitigate | `data-cat={category?.color}` (PaletteId) in MonthlyCard, MonthSheet, CategoryList | closed |
| T-03-03 | Information disclosure | bundle after adding Recharts | high | mitigate | `check:bundle` script (package.json:17, scripts/check-bundle.ts); 03-01 SUMMARY reports clean scan | closed |
| T-03-SC | Tampering | npm installs (recharts, react-is) | high | mitigate | Exact pins `recharts 3.11.3`, `react-is 19.3.1` (package.json:29-30); only install in 03-01 | closed |
| T-03-04 | Tampering | `monthOverMonth`, `yearOverYear`, StatsRow | low | mitigate | `Unavailable` results in src/domain/insights.ts and StatsRow.tsx; node + DOM tests (03-02 SUMMARY) | closed |
| T-03-05 | Tampering | `index.css` theme and `[data-cat]` selectors | low | accept | Static CSS; see Accepted Risks Log | closed |
| T-03-06 | Tampering | Desde/Hasta values in filters | low | mitigate | Bounds compared as text; reversed-range test in FilterBlock.dom.test.tsx | closed |
| T-03-07 | Tampering | deleted category id in filters | low | mitigate | Unknown ids fall back at render via `knownCategoryIds`; FilterBlock.dom.test.tsx | closed |
| T-03-08 | Tampering | pill and chip class names | low | mitigate | Literal class names; color via `data-cat` PaletteId (03-05 SUMMARY) | closed |
| T-03-09 | Tampering | drill-down filters into `filterRows` | low | mitigate | `row.nameKey.includes(q)` substring match (src/domain/filter.ts:32); no `new RegExp` in `src` | closed |
| T-03-10 | Elevation of privilege | drill-down handler | medium | mitigate | Handler sets local state only; no-request/no-write test passes (03-06 SUMMARY) | closed |
| T-03-11 | Tampering | bar `style` values in CategoryList | low | mitigate | Width is a number from integer cents + `%`; hatch is a module constant (03-07 SUMMARY) | closed |
| T-03-12 | Tampering | PayerCard rows, chart keys, pattern ids | medium | mitigate | `dataKey={\`p${index}\`}` (PayerCard.tsx:160); pattern ids from `useId()` (PayerCard.tsx:74) | closed |
| T-03-13 | Information disclosure | real-data reconcile test output | low | mitigate | `.private/` in .gitignore:5; `check:staged` refuses it (package.json:22) | closed |
| T-03-14 | Tampering | name drill-down query | low | mitigate | Plain `Filters.query`, substring match via `nameKey` (filter.ts:32); tested with `a.*(b` | closed |
| T-03-15 | Tampering | month selection from a tap | low | mitigate | Each hit rect carries its month key; sheet title + stepper (03-10 SUMMARY; UAT test 1 passed) | closed |
| T-03-16 | Tampering | legend chip labels | low | mitigate | Text nodes / `aria-label` strings; `data-cat` PaletteId colors (03-10 SUMMARY) | closed |
| T-03-17 | Elevation of privilege | suggestion note → ReviewHost | medium | mitigate | Note opens existing review sheet; writes only via unchanged `useCategoryWrites` + category-only proxy (03-11 SUMMARY; UAT test 5 passed) | closed |
| T-03-18 | Information disclosure | browser bundle at end of phase | high | mitigate | Phase gate ran `npm run check:bundle`, clean (03-11 SUMMARY) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-03-01 | T-03-05 | Theme CSS is static; `[data-cat]` selectors match only closed PaletteId values the app writes; no data reaches a selector, class or style string; nothing is stored (D-06) | plan 03-03 (plan-time disposition) | 2027-01-01 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2027-01-01 | 19 | 19 | 0 | /gsd-secure-phase (L1 grep verification, plan-time register) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2027-01-01
