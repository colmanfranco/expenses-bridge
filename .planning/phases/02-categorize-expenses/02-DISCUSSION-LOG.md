# Phase 2: Categorize Expenses - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-30
**Phase:** 2-categorize-expenses
**Areas discussed:** Tricount categories (raised by the user), Tagging flow on phone, Name matching, Suggestions & bulk confirm

---

## Tricount categories

The user asked: "can we reuse the categories in tricount? and can we assign the categories in the tricount app so then everything gets read from there?" Context shown: the spike found 956/958 entries UNCATEGORIZED, 0 custom; Tricount has no tag-by-name rules; the app stays read-only.

| Option | Description | Selected |
|--------|-------------|----------|
| Hybrid | Keep app tagging and also read Tricount's category per entry | ✓ |
| Read-only signal | Tricount category only feeds the suggestion layer (V2-01 early) | |
| Tricount is the source | All tagging in the Tricount app; drop name rules, bulk confirm, export/import | |
| Ignore for now | Keep V2-01 deferred | |

| Option | Description | Selected |
|--------|-------------|----------|
| Below app exception | App exception > Tricount > name rule > suggestion | |
| Top: Tricount wins | Tricount > app exception > name rule > suggestion | ✓ |
| Below name rule | App exception > name rule > Tricount > suggestion | |

| Option | Description | Selected |
|--------|-------------|----------|
| Fixed map + match by name | Enum table to our 10; custom text matched by label; unmatched falls through | ✓ |
| Auto-create custom categories | Unmatched custom text creates an app category | |
| You decide | Leave to research/planning | |

**User's choice:** Hybrid; Tricount wins; fixed map plus label match.
**Notes:** Claude recorded the consequence that Tricount-tagged entries are locked in the app ("desde Tricount").

---

## Tagging flow on phone

| Option | Description | Selected |
|--------|-------------|----------|
| Tap pill → bottom sheet | Colored chips, "Nueva categoría" | ✓ |
| Native select | Phone picker, no colors | |
| Tap row → detail screen | More taps per tag | |

| Option | Description | Selected |
|--------|-------------|----------|
| In the sheet, before picking | Toggle "Solo este / Todos (N)", default Todos | ✓ |
| Dialog after picking | Extra tap each change | |
| Ask only when it matters | Skip for one-off names | |

| Option | Description | Selected |
|--------|-------------|----------|
| Segmented control at top | "Movimientos / Por nombre", shared filters | ✓ |
| Separate tab | "Etiquetar" tab | |

| Option | Description | Selected |
|--------|-------------|----------|
| Name, count, total, pill | Expandable to show the name's expenses | ✓ |
| Same, no expand | Search in the month list instead | |

**User's choice:** All recommended options.

---

## Name matching

| Option | Description | Selected |
|--------|-------------|----------|
| Case, accents, spaces | 559 → 548 distinct names | ✓ |
| Also ignore digits | 539 names; merges "Regalo 1"/"Regalo 2" | |

| Option | Description | Selected |
|--------|-------------|----------|
| Via suggestions | Keyword table covers both spellings | ✓ |
| Tag each one | Manual only | |

| Option | Description | Selected |
|--------|-------------|----------|
| No (income/settle-up not taggable) | No pill, not in group-by-name view | ✓ |
| Yes | Taggable but never counted | |

**User's choice:** All recommended options.

---

## Suggestions & bulk confirm

| Option | Description | Selected |
|--------|-------------|----------|
| Review sheet by category | Checkboxes, "Confirmar seleccionadas" | ✓ |
| One button | Confirm all, fix afterwards | |
| Per category only | Action per category in group-by-name view | |

| Option | Description | Selected |
|--------|-------------|----------|
| Dashed outline pill | Dashed, no fill, "?" | ✓ |
| Faded pill + label | Opacity plus "sugerida" | |

| Option | Description | Selected |
|--------|-------------|----------|
| Generic + businesses only | No personal names in the public repo | ✓ |
| Anything useful | Any keyword, including personal ones | |

**User's choice:** All recommended options.

---

## Claude's Discretion

- Categories management screen, fixed ~12-color palette, export/import that replaces tags after a confirmation, filter bar layout, Spanish copy beyond fixed strings, whether "Todos (N)" counts Tricount-locked entries.

## Deferred Ideas

- Alias rules merging spelling variants (covered by suggestions for now).
