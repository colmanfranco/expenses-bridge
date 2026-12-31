---
phase: "02"
slug: "categorize-expenses"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-30"
---

# Phase 02 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Tricount → proxy projection | Upstream category text enters the slim DTO | Untrusted strings (`category`, `category_custom`) |
| Browser storage → app | `eb:tags` is read back on load and may be corrupted or hand-edited | Category ids, normalized names, entry ids (low sensitivity) |
| User input → DOM | Expense names and custom labels are rendered in pills, sheets and lists | Untrusted display text |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-02-01 | Tampering | CategoryPill, ExpenseRow | high | mitigate | React text nodes only; 0 `dangerouslySetInnerHTML`/`innerHTML` and 0 `bg-${` in `src` | closed |
| T-02-02 | Tampering | nameRules map | medium | mitigate | `Object.hasOwn` reads in `src/domain/categorize.ts`, computed-key spread writes | closed |
| T-02-03 | Tampering / DoS | tagsStore merge | medium | mitigate | `isValidToken` + `tagsDataSchema.safeParse` per key, `eb:tags-backup:` before drop (`src/state/tagsStore.ts:48,113`) | closed |
| T-02-04 | Information disclosure | `eb:tags` in browser storage | low | accept | See Accepted Risks Log | closed |
| T-02-05 | Tampering | server/project.ts, shared/snapshot.ts | medium | mitigate | String-only projection, Zod defaults in `shared/snapshot.ts:20-21`; text only compared via labelKey | closed |
| T-02-06 | Elevation of privilege | Proxy request surface | high | mitigate | Phase 02.1 adds the POST category write route; threats T-02.1-06 to T-02.1-13 in 02.1-03-PLAN.md replace this closure | superseded |
| T-02-07 | Tampering | exceptions map | medium | mitigate | `Object.hasOwn` reads, computed-key spread writes | closed |
| T-02-08 | Information disclosure | src/domain/suggest.ts | high | mitigate | Brand/generic words only (UAT test 3 pass); `.private/` ignored, 0 tracked files | closed |
| T-02-09 | Tampering | ReviewSheet, confirmSuggestions | medium | mitigate | Text nodes, Map drafts, spread reducer; nothing written before confirm (DOM test) | closed |
| T-02-10 | DoS | src/domain/filter.ts | low | mitigate | 0 `RegExp` in filter.ts; nameKey + substring match | closed |
| T-02-11 | Tampering | NameGroupList | medium | mitigate | Text nodes only; no raw-HTML API | closed |
| T-02-12 | Tampering | CategoryForm labels | high | mitigate | Trimmed, 40-code-point cap, schema-validated, text nodes only | closed |
| T-02-13 | Spoofing / Tampering | custom category ids | medium | mitigate | `cus:` + `crypto.randomUUID()` (ExpenseList.tsx:26, CategoriesScreen.tsx:181); id regex in schema | closed |
| T-02-14 | Tampering (integrity) | deleteCategory, updateCategory | medium | mitigate | Custom-only, confirmed, single store write; dangling id degrades | closed |
| T-02-15 | Tampering | parseTagsFile | high | mitigate | Component removed in quick task 261230-olv (export/import dropped); no attack surface remains | closed |
| T-02-16 | DoS | Import of a large file | medium | mitigate | Component removed in quick task 261230-olv | closed |
| T-02-17 | Information disclosure | Exported file | medium | mitigate | Component removed in quick task 261230-olv | closed |
| T-02-18 | Tampering (integrity) | Import replacing tags | medium | mitigate | Component removed in quick task 261230-olv | closed |
| T-02-19 | Tampering | CategorySheet title, chips, aria-label | high | mitigate | Text nodes and attribute values only; img/onerror DOM test | closed |
| T-02-20 | Tampering | CategoriesScreen rows | medium | mitigate | Schema-validated labels, text nodes only | closed |
| T-02-21 | Tampering | Scope segment label, status announcement | medium | mitigate | Text nodes and attribute values only; img/onerror DOM test | closed |
| T-02-22 | Tampering | TRICOUNT_MAP lookup, custom-text match | medium | mitigate | `Object.freeze` map (categorize.ts:36) read via `Object.hasOwn` | closed |
| T-02-SC | Tampering | npm installs | high | mitigate | No dependency added to package.json since `5caedee` | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-02-01 | T-02-04 | Tags hold category ids, normalized names and entry ids on the user's own device next to the already stored snapshot; no credential involved | Plan 02-03 threat model | 2026-12-30 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-30 | 23 | 23 | 0 | gsd-secure-phase (orchestrator, L1 grep; register authored at plan time) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-30
