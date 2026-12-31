# Phase 3: Spending Insights - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-31
**Phase:** 03-spending-insights
**Areas discussed:** Exclusions, Navigation & drill-down, Insights layout & figures, Period rules & dark mode

---

## Exclusions

| Option | Description | Selected |
|--------|-------------|----------|
| Per device (Recommended) | localStorage `excluded[]`, each phone its own | |
| Shared via a category | Reserved "Excluido" category written to Tricount | |
| Per device + export later | Per device now, sharing deferred | |

**User's choice (free text):** Proposed an outlier toggle instead (hide expenses above 2–3× the category average). Claude flagged the conflict with Out of Scope "Auto-detected outliers" and asked: replace or add, threshold, default.
**Follow-up (free text):** "I don't think we should build something like a per-expense exclude from graph, that seems unnecessary. First we want to look at the data we have in different forms, by month, by category, by month and category, outliers, higher months expenses, etc. We can think about excluding in the future."
**Notes:** EXP-05 dropped from Phase 3; outliers become a view (biggest expenses, top months).

---

## Navigation & drill-down

| Option | Description | Selected |
|--------|-------------|----------|
| Top tabs (Recommended) | "Gastos \| Resumen" under the header, no router | ✓ |
| Bottom tab bar | Fixed bar, overlaps bottom sheets/alerts | |
| Insights first | Top tabs, Resumen default | |

| Option | Description | Selected |
|--------|-------------|----------|
| Jump to Gastos, filtered (Recommended) | Switch tab with filters set | ✓ |
| Sheet inside Insights | Second list in a sheet | |
| You decide | | |

| Option | Description | Selected |
|--------|-------------|----------|
| One shared period model (Recommended) | Gastos gains Insights presets + custom range; separate values | ✓ |
| Fully shared filters | One filter set for both tabs | |
| Separate, drill-down sets month only | | |

| Option | Description | Selected |
|--------|-------------|----------|
| No, start fresh (Recommended) | Nothing persisted | ✓ |
| Remember the tab only | | |
| Remember tab and filters | | |

---

## Insights layout & figures

| Option | Description | Selected |
|--------|-------------|----------|
| One scrolling page (Recommended) | Filters, stats row, cards in order | ✓ |
| Sub-views | Segmented control inside Resumen | |
| You decide | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Stacked bars + tap a month (Recommended) | Month breakdown sheet with "Ver gastos" | ✓ |
| Add a category × month table | Heatmap grid | |
| Stacked bars only | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Count as their category, note the share (Recommended) | Note links to Revisar | ✓ |
| Separate suggested from confirmed | Solid + hatched bars | |
| Count silently | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Top 10, expandable (Recommended) | 5 rows, "Ver más" to 10, tap drills down | ✓ |
| Top 5 fixed | | |
| You decide | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Split bar + totals (Recommended) | Plus per-month two-series trend | ✓ |
| Totals only | | |
| Donut | | |

---

## Period rules & dark mode

| Option | Description | Selected |
|--------|-------------|----------|
| Show it, but keep it out of stats (Recommended) | Faded "en curso" month | ✓ |
| Treat it like any month | | |
| Hide it | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Same months, this year vs last (Recommended) | Stat with "sin datos del año anterior" fallback | ✓ |
| Per-month overlay | Line per year | |
| Both | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Whole app follows the system (Recommended) | prefers-color-scheme, no toggle | ✓ |
| Charts dark-ready only | | |
| Drop dark mode | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Reuse the pill palette (Recommended) | Same color per category everywhere | ✓ |
| You decide | | |

---

## Claude's Discretion

- Spanish copy details, card styling, chart sizes and tooltips; placement of the income count and the suggestion note; custom-range picker form; payer colors; empty states.

## Deferred Ideas

- Per-expense exclusion (EXP-05); outlier-hiding toggle; category × month heatmap; YoY per-year overlay chart.
