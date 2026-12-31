---
phase: 02-categorize-expenses
review: 02-REVIEW.md
recorded: 2026-12-30
counts: { critical: 0, warning: 6, info: 5 }
---

# Phase 02 — Code Review Disposition

| ID | Severity | Disposition | Evidence |
|----|----------|-------------|----------|
| WR-01 | warning | fixed | a148037: Sheet closes only for clicks outside the dialog rect; Sheet.dom.test.tsx |
| WR-02 | warning | fixed | a031a44: effective filters derived; deleted category counts as unset |
| WR-03 | warning | fixed | 8c35160: writers refuse `__proto__`, nameKey maps it to `_proto_`; round-trip tests |
| WR-04 | warning | fixed | 02d5cab: import validates custom categories with validateCategoryLabel and unique ids (reason 'categories'); stored schema unchanged |
| WR-05 | warning | fixed | d07e573: removed ref-callback timer cleanup (effect in disguise) |
| WR-06 | warning | fixed | 9515e08: revokeObjectURL deferred 10 s |
| IN-01 | info | fixed | e99f43b: justification comment on Header's cooldown-timer useEffect |
| IN-02 | info | deferred | role=status mounts together with its content in ExportImport. Fix: keep the live region mounted |
| IN-03 | info | deferred | "Este mes" is read once at mount and goes stale across a month boundary |
| IN-04 | info | deferred | FilterBar aria-controls points at an unmounted panel |
| IN-05 | info | deferred | jsdom close() shim differs from browsers (fires on a closed dialog) |

Related note from the fixer (not a separate finding): `payerName` filter has the same stale-value shape as WR-02 if the member list changes after a refresh; deferred.

## Pass 2 (02-REVIEW.md, 4ae828e; fixed 2026-12-31 after Phase 02.1)

| ID | Severity | Disposition | Evidence |
|----|----------|-------------|----------|
| WR-07 | warning | fixed | 189b559: refused press sets one timeout that hides the cooldown hint at window end; no new effect |
| WR-08 | warning | skipped (stale) | Phase 02.1 removed per-expense exceptions; scopeCount counts every row of the name by design (D-02) |
| WR-09 | warning | fixed | 4996211: createCategory/updateCategory persist label.trim(); rehydrate tests |
| WR-10 | warning | fixed | 56b4c33: derived filters reset a payer no longer a member and a month with no expenses |
| IN-06 | info | fixed | abad659: updatedAt degrades to --:-- on a bad instant; age phrase moved to es.justNow, passed in by App |
| IN-07 | info | fixed | 7a176c2: FilteredExpenses reads knownCategoryIds directly |
| IN-08 | info | fixed | 224c79b: repeated announcement gets an alternating zero-width suffix in the handler; needs a real screen-reader check |
