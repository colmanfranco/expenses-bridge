---
phase: 01
review: 01-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: fixed
    title: "A remembered tricount that fails with no cached snapshot is a dead end"
  - id: WR-02
    severity: warning
    disposition: fixed
    title: "Unguarded `localStorage` reads can crash the render, and a storage failure fails an otherwise successful load"
  - id: WR-03
    severity: warning
    disposition: fixed
    title: "A failed polyfill chunk load leaves a blank page"
  - id: WR-04
    severity: warning
    disposition: open
    title: "The \"estado nuevo ... sí cuenta en el total\" warning also counts rows that do not count"
  - id: WR-05
    severity: warning
    disposition: open
    title: "Upstream entries under a non-`RegistryEntry` key, or with a non-object value, vanish without being counted"
  - id: WR-06
    severity: warning
    disposition: skipped
    title: "Unexpected errors in the proxy collapse into UPSTREAM_UNAVAILABLE with no logged cause"
  - id: WR-07
    severity: warning
    disposition: open
    title: "Registration that fails on a network error or timeout leaves a misleading PENDING file"
  - id: WR-08
    severity: warning
    disposition: skipped
    title: "Money is always formatted as euros even though the ledger carries a registry currency"
  - id: IN-01
    severity: info
    disposition: open
    title: "A login response with `UserPerson.id: null` yields user id 0"
  - id: IN-02
    severity: info
    disposition: open
    title: "`capture` prints individual rows and accepts the production credentials file"
  - id: IN-03
    severity: info
    disposition: open
    title: "No HTTP security headers on the SPA"
  - id: IN-04
    severity: info
    disposition: open
    title: "The cooldown `aria-label` replaces the button's accessible name"
  - id: IN-05
    severity: info
    disposition: open
    title: "Generality without instantiation: `ENTRY_COUNT_MODE`"
  - id: IN-06
    severity: info
    disposition: open
    title: "Unused fields on `Ledger`"
  - id: IN-07
    severity: info
    disposition: open
    title: "Small tooling hazards"
open: 15
total: 15
recorded: 2026-12-30T11:21:05.451Z
---

# Phase 01: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | fixed | Fixed by 01-08 (7455e11); confirmed in 01-REVIEW-GAPS.md |
| WR-02 | warning | fixed | Fixed by 01-08 (78cf8f5) and 01-09 (f3797ce); confirmed in 01-REVIEW-GAPS.md |
| WR-03 | warning | fixed | Fixed by 01-09 (cbc6ed6); reload-only per D-22; confirmed in 01-REVIEW-GAPS.md |
| WR-04 | warning | open | - |
| WR-05 | warning | open | - |
| WR-06 | warning | skipped | User decision 2026-12-30: good enough as is |
| WR-07 | warning | open | - |
| WR-08 | warning | skipped | User decision 2026-12-30: EUR-only formatting is fine |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |
| IN-04 | info | open | - |
| IN-05 | info | open | - |
| IN-06 | info | open | - |
| IN-07 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
