# Phase 1 — UI Review

**Audited:** 2026-12-30
**Baseline:** Abstract 6-pillar standards (no UI-SPEC.md exists for this phase). Project copy rules from CONTEXT.md (D-01..D-24) used as the behavioral contract.
**Screenshots:** not captured (no dev server on localhost:3000, 5173 or 8080). Code-only audit; visual pillars are scored from Tailwind class analysis and component structure, not rendered output.
**Interaction captures:** off (workflow.ui_interaction_capture is false). Interaction findings are code-derived.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Specific Spanish error copy, but `tú`/`vosotros` mixed on the paste screen and a developer instruction is shown to end users |
| 2. Visuals | 3/4 | Clear hierarchy (title 2xl, total lg, rows), but the refresh button's aria-label hides its visible label |
| 3. Color | 3/4 | Neutral base with semantic amber/red; dark variant exists on one component only; greyed rows at 60% opacity risk contrast |
| 4. Typography | 3/4 | 4 sizes and 3 weights in use; `font-medium` appears once and is the only use of that weight |
| 5. Spacing | 3/4 | Tailwind scale throughout, no arbitrary values; mixed half-steps and `gap` vs `gap-x/gap-y` variants |
| 6. Experience Design | 3/4 | Loading, error, stale, empty, cooldown and crash states all present; cooldown is communicated only by a tooltip, and reset is destructive without confirmation |

**Overall: 18/24**

No pillar scored 1. No defect was found that blocks completing the core task (paste link, see totals and list). The findings below are WARNING-level.

---

## Top 3 Priority Fixes

1. **Refresh button accessible name is replaced by the cooldown message** — screen-reader users hear "Espera unos segundos antes de volver a actualizar" instead of "Actualizar", and the visible label is no longer exposed. Impact: the one refresh control becomes ambiguous for assistive tech during the 30 s cooldown. Fix: in `src/features/expenses/Header.tsx` remove `aria-label` (lines 69-70) and keep the `title` only, or add a visible "Disponible en Ns" label while `coolingDown` is true.
2. **Mixed address form on the first screen** — tagline says "Pega el enlace de **vuestro** Tricount" (`src/i18n/es.ts`, `tagline`) while the field label says "Pega el enlace de **tu** Tricount" and the crash copy says "tu Tricount". Impact: the same screen speaks in two voices, which reads as unpolished in a two-person app. Fix: pick one form (tú is used in 3 of 4 strings) and change `tagline` to "Pega el enlace de tu Tricount y mira los gastos al día."
3. **End users see an operator instruction** — D-04 copy `TOKEN_NOT_ALLOWED` tells the user to "Añade su código a TRICOUNT_ALLOWED_TOKENS en Vercel y vuelve a desplegar." (`src/i18n/es.ts`). The partner using the app cannot act on this and it exposes internal config. Impact: a dead-end message for the second user. Fix: keep the operator detail in server logs or a README; show the user "Este Tricount no está autorizado en esta app. Pide a quien la mantiene que lo añada." (D-04 explicitly chose helpful over hiding, so confirm this trade-off with the user before changing it).

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

Strengths:
- Error messages are specific and actionable per code (`src/i18n/es.ts`, `messages`): `UPSTREAM_RATE_LIMITED` says to wait before pressing Actualizar; `NETWORK_ERROR` says to check the connection.
- Stale banner gives reason and age: "No se pudo actualizar: … Mostrando datos de hace 2 h." Good D-07 behavior.
- Empty state (`noMovements`), loading (`loadingExpenses`), and crash recovery (`crashed` + `backToStart`) have Spanish copy and no generic "Something went wrong".
- No generic labels found: no "Submit", "OK", "Click here" in `src/`.

Findings:
- WARNING: `tagline` uses "vuestro" while `pasteLabel` and `crashed` use "tu" (`src/i18n/es.ts`). Same screen, two registers.
- WARNING: `TOKEN_NOT_ALLOWED` and `PROXY_NOT_CONFIGURED` expose env var names (`TRICOUNT_ALLOWED_TOKENS`, `TRICOUNT_*`) to end users. Shown in `PasteBox` via `errorMessage`.
- INFO: `TRICOUNT_NOT_FOUND` reads "Tricount no encuentra este tricount." (redundant subject). Suggested: "No encontramos ese Tricount. Comprueba el enlace."

### Pillar 2: Visuals (3/4)

Strengths:
- Clear focal hierarchy in `Header.tsx`: `h1` title `text-2xl font-bold`, members `text-sm text-gray-600`, total `text-lg font-semibold`, then count line.
- `ExpenseRow.tsx`: name bold and truncating, amount right-aligned with `tabular-nums`, meta line `text-xs text-gray-600`. Phone-first layout (`max-w-2xl`, `flex-wrap`, `truncate`).
- Viewport meta and `lang="es"` present in `index.html`.

Findings:
- WARNING: `Header.tsx:69-70` sets `title` and `aria-label` to the cooldown string while the button text is "↻ Actualizar". The accessible name no longer matches the visible label (WCAG 2.5.3 Label in Name).
- INFO: the "↻" glyph is decorative text with no `aria-hidden`; screen readers may announce it.
- INFO: the sort toggle (`ExpenseList.tsx`) has no group label; the two `aria-pressed` buttons are announced without context.

### Pillar 3: Color (3/4)

Usage counts (non-test `.tsx`): `text-gray-600` x7, `text-white`/`bg-black` x4 each (primary buttons act as the accent), `text-blue-700` x2 (links: "Cambiar"), amber family for warnings and stale banner, red family for errors.

Distribution is roughly neutral 80%, black primary actions, and semantic warning colors. No hardcoded hex or rgb values found. No brand accent is defined, so the 60/30/10 split is not a meaningful contract here.

Findings:
- WARNING: `ExpenseRow.tsx` greys excluded rows with `opacity-60` on the whole `<li>`. Combined with `text-gray-600` meta text this drops contrast well below WCAG AA for the secondary line. Fix: apply the dimming to the name and amount only, or use a solid grey token that meets 4.5:1.
- WARNING: `StaleBanner.tsx` is the only component with `dark:` variants. Tailwind v4 follows `prefers-color-scheme`, so in OS dark mode this banner switches to dark amber while every other surface stays light. Either add dark variants across the app or remove them from the banner.
- INFO: `text-blue-700` links and black buttons are two different interactive colors. Pick one.

### Pillar 4: Typography (3/4)

Size usage: `text-2xl` x2 (titles), `text-lg` x1 (total), `text-sm` x10, `text-xs` x2 (meta), plus the default base size. Four named sizes, within a reasonable limit.

Weight usage: `font-bold` x3, `font-semibold` x2, `font-medium` x1.

Findings:
- WARNING: three weights for a page with a single heading style. `font-medium` appears only on the paste label (`PasteBox.tsx`); `font-semibold` appears on the total and the warning. Consolidate to `font-semibold` for labels and totals and `font-bold` for headings and row names.
- INFO: the 12px meta line (`text-xs`) carries date and payer, which are needed to read each row. Consider `text-sm` for legibility on phones.

### Pillar 5: Spacing (3/4)

Spacing uses the Tailwind scale throughout (`p-2`, `p-3`, `p-4`, `p-6`, `space-y-1/3/4`, `gap-2/3`). No arbitrary bracket values (`[…px]`) found.

Findings:
- WARNING: half-steps `py-0.5` and `px-1.5` on the excluded-reason badge (`ExpenseRow.tsx`) break the otherwise 4px-based rhythm used on the rest of the row. Minor, but visible next to `py-2` on the row.
- INFO: the header mixes `gap-x-3 gap-y-1` (line 58 area) with `gap-3` on the Cambiar row. Same visual role, two gap idioms.
- INFO: the page gutter is `p-4` on every screen, but the paste card uses `p-6`. Acceptable for a card, but it is the only card-level padding in the app.

### Pillar 6: Experience Design (3/4)

States covered:
- Loading: remembered tricount shows `animate-pulse` "Cargando gastos…" (`App.tsx`); paste box shows "Cargando…" and disables submit while busy.
- Error: `PasteBox` shows `role="alert"` with the mapped error; remembered tricount with no cache shows the error with Actualizar and Cambiar (D-07/D-08).
- Stale: `StaleBanner` above cached data when the refresh fails (`role="alert"`, age label).
- Empty: `ExpenseList` shows `noMovements` when there are no rows.
- Cooldown: refresh disabled for 30 s after press (`Header.tsx`).
- Crash: `AppErrorBoundary` with fixed copy and "Volver al inicio".
- Unsupported browser: `main.tsx` shows a no-button screen when native Temporal is absent (D-23).
- Retry on same token: `App.tsx` `submit` refetches instead of silently doing nothing.

Findings:
- WARNING: the cooldown is communicated only by `title` and by an accessible-name change (see Pillar 2). Touch users on phones (the stated primary device, D-09) never see the tooltip, so a disabled button appears broken for 30 s with no reason. Fix: show a short visible note ("Disponible en 30 s") while `coolingDown`.
- WARNING: "Volver al inicio" (`AppErrorBoundary.backToStart`) deletes the stored snapshot for the active tricount with no confirmation. The data is re-fetchable from the live API, so impact is low, but the action is destructive and labeled as a navigation. Decision D-24 covers the behavior; the label could say what it does ("Volver al inicio y borrar los datos guardados") or the user could confirm this is acceptable.
- WARNING: on the paste screen, the first-visit `PasteBox` `role="alert"` paragraph is always rendered (empty when no error). Harmless, but screen readers may treat any later text as a new alert without a live-region change. Fine to leave; noted for completeness.
- Registry audit: `components.json` not present; no third-party registry audit applicable.

---

## Scoring Notes

- The `Unsupported browser` screen (D-23) is a deliberate product decision: iOS or Safari versions below 27.3 and older Chrome/Firefox cannot use the app at all. Not scored as a defect, but it is the largest real-world gate for the second user. Confirm with the user that this is intended.
- Screenshots were not captured, so layout at 375px, 768px and 1440px is unverified. The Pillar 5 and 6 scores are the least certain of the six.

---

## Files Audited

- `src/App.tsx`
- `src/AppErrorBoundary.tsx`
- `src/main.tsx`
- `src/i18n/es.ts`
- `src/index.css`
- `src/features/expenses/Header.tsx`
- `src/features/expenses/ExpenseList.tsx`
- `src/features/expenses/ExpenseRow.tsx`
- `src/features/expenses/StaleBanner.tsx`
- `src/features/setup/PasteBox.tsx`
- `src/features/setup/ErrorScreen.tsx`
- `src/data/useSnapshot.ts`
- `src/domain/format.ts`
- `index.html`
- `.planning/phases/01-live-tricount-expenses/01-CONTEXT.md` and `01-0{1..9}-SUMMARY.md` (read as baseline; SUMMARY files not re-verified against code beyond the components above)
