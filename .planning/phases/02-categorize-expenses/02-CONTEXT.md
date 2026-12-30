# Phase 2: Categorize Expenses - Context

**Gathered:** 2026-12-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Every spending expense in the Expenses tab shows a category and can be tagged: by name (a rule that also covers future expenses with that name), as a single-expense exception, or by confirming keyword suggestions in bulk. A category set on an entry inside the Tricount app is read through the proxy and used as well. The list gains search and filters (name, category including "Sin categoría", payer, period) and a group-by-name view for fast tagging. Users can create, rename, recolor and delete custom categories. Tags persist in localStorage keyed by tricount token, and they can be exported to and imported from a JSON file.

Not in this phase: the Insights tab and charts, and "excluir de los gráficos" (EXP-05). Both belong to Phase 3. Writing anything to Tricount is never in scope.

</domain>

<decisions>
## Implementation Decisions

### Tricount's own categories (hybrid source)
- **D-01:** Hybrid model. The app keeps its own tagging (name rules, exceptions, keyword suggestions), and it also reads each entry's Tricount category (`category` enum and `category_custom` text) through the proxy. The proxy projection and the snapshot schema gain these fields. This pulls V2-01 forward into Phase 2, in a stronger form than "suggestion source".
- **D-02:** Precedence, highest first: **Tricount category > app per-expense exception > confirmed name rule > keyword suggestion > Sin categoría.** This replaces the precedence in CAT-04 and in ROADMAP Phase 2 success criterion 3. Planning must update REQUIREMENTS.md (CAT-04, V2-01) and the ROADMAP wording to match.
- **D-03:** An entry with a Tricount category shows it locked in the app, with a small "desde Tricount" marker. Its category cannot be changed in the app; the user changes it in Tricount. A "Todos con este nombre" rule leaves such entries untouched, and so does a bulk confirm.
- **D-04:** Mapping: a fixed table maps each Tricount enum value to one of our categories (e.g. GROCERIES → supermercado). `category_custom` text matches one of our categories (predefined or custom) by label, ignoring case, accents and surrounding spaces. `UNCATEGORIZED`, unmapped values, and custom text that matches nothing count as "no Tricount category", and the next precedence level decides.

### Tagging flow on phone
- **D-05:** Tapping the category pill on a row opens a bottom sheet that lists every category as a large colored chip (predefined and custom), plus "Nueva categoría".
- **D-06:** In the month list, the sheet starts with a toggle "Solo este | Todos "<nombre>" (N)" that defaults to Todos. Choosing "Solo este" writes an exception; "Todos" writes a name rule. In the group-by-name view the sheet has no toggle, since a choice there always sets the name rule.
- **D-07:** A segmented control "Movimientos | Por nombre" sits next to the existing date/amount sort. Search and filters apply to both views.
- **D-08:** Each row in the group-by-name view shows name, count, total and category pill (e.g. "Merca · 23 × · 1.234,50 €"). Untagged and suggested names come first, then the rest by total. Tapping the name expands that name's expenses inline.

### Name matching
- **D-09:** Two names are the same for a name rule when they match after case folding, accent stripping, trimming and whitespace collapsing ("BonArea" = "Bonarea", "Cafè" = "Cafe"). Digits are kept, so "Nafta2" ≠ "Nafta". On the real data this gives 559 → 548 distinct names. — **Reversibility:** costly — stored name rules are keyed by the normalized name, so changing the normalization later needs a localStorage migration that re-keys existing rules.
- **D-10:** Spelling variants ("Merca"/"Mercadona", "Birris"/"Birras"/"Birri"/"Birres") stay separate names. The keyword table covers both spellings, so they get the same suggestion and are confirmed together in bulk.
- **D-11:** Income ("Ingreso") and settle-up ("Liquidación") rows cannot be tagged. They keep their grey badge with no category pill, and the group-by-name view leaves them out.

### Suggestions and bulk confirm
- **D-12:** A strip "N sugerencias pendientes · Revisar" opens a review sheet that groups names by suggested category. Each name has a checkbox, all ticked by default, and "Confirmar seleccionadas" writes name rules for the ticked names. To handle a wrong suggestion, the user unticks it or taps its pill to pick another category.
- **D-13:** Pill states: an unconfirmed suggestion has a dashed outline in the category color, no fill and a small "?". A confirmed rule is a solid filled pill. A Tricount category is a solid pill with a small Tricount marker. An exception is a solid pill with a small dot. Insights (Phase 3) count suggestions until they are confirmed (CAT-05).
- **D-14:** The keyword table is tuned against the real distinct-name list in the git-ignored `.private/snapshot.json`. The repo is public (Phase 1 D-14), so the committed table holds only shop/brand names and generic words (mercadona, ametller, bonpreu, gasolina, taxi, pizza, birr…). Names of people and private terms never go into committed code or tests; the user tags those by hand.

### Rulings recorded during planning (2026-12-30)
- **D-15:** Tricount `SHOPPING`, `INSURANCE`, and `OTHER` with no custom text stay unmapped in the D-04 table. They count as "no Tricount category", so the next precedence level decides. A later mapping is a one-line table edit. (Closes RESEARCH Open Question 1.)
- **D-16:** "Sin categoría" is an explicit, assignable choice: the reserved id `none`. It is the first chip in the tagging sheet. Choosing it writes an explicit rule or exception that overrides a lower-precedence rule or suggestion. It is also the default target in the delete-category dialog. (This records the user's ruling in 02-UI-SPEC.md and closes RESEARCH Open Question 2.)
- **D-17:** SETTLED-status expense rows can be tagged like any other expense and appear in the group-by-name view. Their amounts are excluded from totals. (Confirms RESEARCH assumption A4.)

### Rulings after execution (2026-12-30)
- **D-18:** User decision 2026-12-30 (quick task 261230-olv): the "Movimientos | Por nombre" view toggle and the group-by-name view are removed, which supersedes D-07 and D-08, the group-view sentence of D-06, and the group-view mentions in D-11 and D-17; the list shows rows only, with the Fecha | Importe sort always visible. Tags export/import (STOR-02, the Export/import item under Claude's Discretion) is removed too; the user does not need it.

### Claude's Discretion
- Custom category management (CAT-07, CAT-08): a "Categorías" screen opened from the header. It lists predefined categories (no delete) and custom ones (rename, recolor, delete). Deleting shows the usage count and a target category (default Sin categoría).
- Custom category colors: a fixed palette of about 12 colors that read well in light and dark mode, not a free color picker.
- Export/import (STOR-02): export downloads a versioned JSON file. Import validates the file with Zod and shows a confirmation with what will change ("N reglas, M excepciones, K categorías"), then replaces the current tricount's tags.
- Filter bar layout on a phone (search plus category, payer and period), and the period options for the list.
- Exact Spanish copy beyond the strings fixed above, sheet animations and visual details.
- Whether the "Todos (N)" count includes Tricount-locked entries. Either way, D-03 still holds.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project scope and requirements
- `.planning/PROJECT.md` — constraints (read-only proxy, localStorage only, es-ES, public repo) and key decisions
- `.planning/REQUIREMENTS.md` — EXP-01, EXP-02, EXP-04, CAT-01..08, STOR-01, STOR-02; CAT-04 and V2-01 need updating per D-01/D-02
- `.planning/ROADMAP.md` §Phase 2 — goal, success criteria, note on tuning keywords against the fixture

### Prior phase
- `.planning/phases/01-live-tricount-expenses/01-CONTEXT.md` — D-03 (storage keyed by token, "Cambiar" keeps data), D-09..D-12 (phone-first rows, month headers, greyed income/settle-up, room for a category pill), D-14 (public repo, nothing sensitive committed), D-17 (redacted git-ignored fixture)
- `.planning/phases/01-live-tricount-expenses/01-SPIKE.md` §6 — Tricount `category` / `category_custom` fields exist on every entry; 956/958 UNCATEGORIZED today

### Research
- `.planning/research/ARCHITECTURE.md` — Pattern 5 (UserData: nameRules / overrides / custom categories; derived suggestions), `resolveCategory`, suggester (token-prefix match, table order = priority), stable category ids, reducer hygiene; Tricount category row in the normalization table
- `.planning/research/STACK.md` — Zustand `persist` with version/migrate, Zod for persisted blobs
- `.planning/research/PITFALLS.md` — data-correctness and storage pitfalls

### Upstream API
- https://github.com/elrandar/tricount-api/blob/main/API.md — entry fields `category` / `category_custom`; source of the Tricount category enum values for the D-04 mapping table

### Reference UI
- "Pagos y gastos" artifact (Gastos tab), https://claude.ai/artifact/Xt42G8ZeGtuM9HQV8XdetZ — private to the user; source of the 10 predefined categories, the keyword suggestion seed and the tagging-by-concept behavior

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/storage/browserStorage.ts`: never-throwing localStorage port; reuse for the tags store (a write that fails must not break the UI).
- `src/state/appStore.ts`: Zustand `persist` pattern with `name`, `version`, `partialize` and a validating `merge`; the tags store follows the same pattern under an `eb:` key keyed by token.
- `src/domain/normalize.ts` `LedgerRow`: has `id`, `name`, `month`, `amountMinor`, `payerName`, `counts`, `excludedReason`. It needs a normalized name key and the mapped Tricount category.
- `src/domain/list.ts` `sortExpenses` / `groupByMonth`: pure helpers; filters and group-by-name belong next to them.
- `src/features/expenses/ExpenseRow.tsx`: D-12 layout with room for the pill; badges for non-counting rows.
- `src/domain/format.ts` (`formatEur`, `monthLabel`), `src/i18n/es.ts` (all Spanish strings live here).

### Established Patterns
- Pure domain layer (no React, DOM or fetch) with unit tests in `tests/domain/`; components get DOM tests (`*.dom.test.tsx`).
- Integer-cent money; dates bucketed from strings via Temporal (native only, D-23).
- Plain Tailwind; no shadcn components installed yet, so the bottom sheet and segmented control are new UI pieces.
- Snapshot validated with Zod (`shared/snapshot.ts`, `schema: z.literal(1)`). Adding category fields changes the proxy → browser contract and the disposable snapshot cache (`eb:snap:<token>`).

### Integration Points
- `server/project.ts` (raw → Snapshot projection) and `shared/snapshot.ts`: add Tricount `category` / `category_custom`.
- `src/App.tsx` → `ExpenseList`: the view toggle, filters and suggestion strip go in here; the header needs an entry point to "Categorías" and export/import.
- `tests/fixtures/synthetic-*.json`: extend with category fields (synthetic data only; never copy real names).

</code_context>

<specifics>
## Specific Ideas

- Fixed copy: "Solo este | Todos "<nombre>" (N)", "Movimientos | Por nombre", "N sugerencias pendientes · Revisar", "Confirmar seleccionadas", "Nueva categoría", "Sin categoría", "desde Tricount".
- Group-by-name row example: "Merca · 23 × · 1.234,50 €".
- Real-data facts (from `.private/snapshot.json`): 958 entries, 559 distinct names. The most frequent names are Ametller (69), Bonpreu (47), Merca (43), Super (23), Gasolina (14), Mercadona (14), Nafta (12), Condis (11), and variants of Birris/Birras/Birri/Birres. Combined names like "Bonpreu+Ametller" exist.

</specifics>

<deferred>
## Deferred Ideas

- Merging spelling variants into one name (alias rules such as "Merca" = "Mercadona"). Suggestions cover this for now (D-10), so it was not requested as a feature.

</deferred>

---

*Phase: 02-categorize-expenses*
*Context gathered: 2026-12-30*
