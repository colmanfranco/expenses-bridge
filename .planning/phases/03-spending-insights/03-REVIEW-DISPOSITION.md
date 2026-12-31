---
phase: 03
review: 03-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: open
    title: "A drill-down from Resumen can show a different count than the figure that was tapped"
  - id: WR-02
    severity: warning
    disposition: open
    title: "A month in the future is labelled \"en curso\" and gets the running treatment"
  - id: WR-03
    severity: warning
    disposition: open
    title: "\"Today\" is frozen at mount, so the month status goes stale in a long-lived tab"
  - id: IN-01
    severity: info
    disposition: open
    title: "The `HATCH_STYLE` constant is copy-pasted in three files"
  - id: IN-02
    severity: info
    disposition: open
    title: "The period sentence is built twice"
  - id: IN-03
    severity: info
    disposition: open
    title: "`payerChartLabel` assumes exactly two payers"
  - id: IN-04
    severity: info
    disposition: open
    title: "The `categoryDrill` comment says the result \"never aliases the Resumen state\", but `period` is shared"
  - id: IN-05
    severity: info
    disposition: open
    title: "`focusSummary` is a one-shot flag that can outlive the drill that set it"
  - id: IN-06
    severity: info
    disposition: open
    title: "One refund row would break Resumen's invariants, with no guard (D-18)"
open: 9
total: 9
recorded: 2026-12-31T21:59:14.420Z
---

# Phase 03: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | open | - |
| WR-02 | warning | open | - |
| WR-03 | warning | open | - |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |
| IN-04 | info | open | - |
| IN-05 | info | open | - |
| IN-06 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
