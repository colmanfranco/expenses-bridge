# Phase 2: Categorize Expenses - Research

**Researched:** 2026-12-30
**Domain:** Client-side categorization (derived-data model, versioned localStorage, phone-first tagging UI) over the Phase 1 snapshot, plus a small proxy projection change
**Confidence:** HIGH for the data model, storage and proxy change (read from the code and measured on the real list); MEDIUM for the bottom-sheet and test-environment details; LOW only where marked `[ASSUMED]`

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Tricount's own categories (hybrid source)**
- **D-01:** Hybrid model. The app keeps its own tagging (name rules, exceptions, keyword suggestions), and it also reads each entry's Tricount category (`category` enum and `category_custom` text) through the proxy. The proxy projection and the snapshot schema gain these fields. This pulls V2-01 forward into Phase 2, in a stronger form than "suggestion source".
- **D-02:** Precedence, highest first: **Tricount category > app per-expense exception > confirmed name rule > keyword suggestion > Sin categoría.** This replaces the precedence in CAT-04 and in ROADMAP Phase 2 success criterion 3. Planning must update REQUIREMENTS.md (CAT-04, V2-01) and the ROADMAP wording to match.
- **D-03:** An entry with a Tricount category shows it locked in the app, with a small "desde Tricount" marker. Its category cannot be changed in the app; the user changes it in Tricount. A "Todos con este nombre" rule leaves such entries untouched, and so does a bulk confirm.
- **D-04:** Mapping: a fixed table maps each Tricount enum value to one of our categories (e.g. GROCERIES → supermercado). `category_custom` text matches one of our categories (predefined or custom) by label, ignoring case, accents and surrounding spaces. `UNCATEGORIZED`, unmapped values, and custom text that matches nothing count as "no Tricount category", and the next precedence level decides.

**Tagging flow on phone**
- **D-05:** Tapping the category pill on a row opens a bottom sheet that lists every category as a large colored chip (predefined and custom), plus "Nueva categoría".
- **D-06:** In the month list, the sheet starts with a toggle "Solo este | Todos "<nombre>" (N)" that defaults to Todos. Choosing "Solo este" writes an exception; "Todos" writes a name rule. In the group-by-name view the sheet has no toggle, since a choice there always sets the name rule.
- **D-07:** A segmented control "Movimientos | Por nombre" sits next to the existing date/amount sort. Search and filters apply to both views.
- **D-08:** Each row in the group-by-name view shows name, count, total and category pill (e.g. "Merca · 23 × · 1.234,50 €"). Untagged and suggested names come first, then the rest by total. Tapping the name expands that name's expenses inline.

**Name matching**
- **D-09:** Two names are the same for a name rule when they match after case folding, accent stripping, trimming and whitespace collapsing ("BonArea" = "Bonarea", "Cafè" = "Cafe"). Digits are kept, so "Nafta2" ≠ "Nafta". On the real data this gives 559 → 548 distinct names. — **Reversibility:** costly — stored name rules are keyed by the normalized name, so changing the normalization later needs a localStorage migration that re-keys existing rules.
- **D-10:** Spelling variants ("Merca"/"Mercadona", "Birris"/"Birras"/"Birri"/"Birres") stay separate names. The keyword table covers both spellings, so they get the same suggestion and are confirmed together in bulk.
- **D-11:** Income ("Ingreso") and settle-up ("Liquidación") rows cannot be tagged. They keep their grey badge with no category pill, and the group-by-name view leaves them out.

**Suggestions and bulk confirm**
- **D-12:** A strip "N sugerencias pendientes · Revisar" opens a review sheet that groups names by suggested category. Each name has a checkbox, all ticked by default, and "Confirmar seleccionadas" writes name rules for the ticked names. To handle a wrong suggestion, the user unticks it or taps its pill to pick another category.
- **D-13:** Pill states: an unconfirmed suggestion has a dashed outline in the category color, no fill and a small "?". A confirmed rule is a solid filled pill. A Tricount category is a solid pill with a small Tricount marker. An exception is a solid pill with a small dot. Insights (Phase 3) count suggestions until they are confirmed (CAT-05).
- **D-14:** The keyword table is tuned against the real distinct-name list in the git-ignored `.private/snapshot.json`. The repo is public (Phase 1 D-14), so the committed table holds only shop/brand names and generic words (mercadona, ametller, bonpreu, gasolina, taxi, pizza, birr…). Names of people and private terms never go into committed code or tests; the user tags those by hand.

### Claude's Discretion
- Custom category management (CAT-07, CAT-08): a "Categorías" screen opened from the header. It lists predefined categories (no delete) and custom ones (rename, recolor, delete). Deleting shows the usage count and a target category (default Sin categoría).
- Custom category colors: a fixed palette of about 12 colors that read well in light and dark mode, not a free color picker.
- Export/import (STOR-02): export downloads a versioned JSON file. Import validates the file with Zod and shows a confirmation with what will change ("N reglas, M excepciones, K categorías"), then replaces the current tricount's tags.
- Filter bar layout on a phone (search plus category, payer and period), and the period options for the list.
- Exact Spanish copy beyond the strings fixed above, sheet animations and visual details.
- Whether the "Todos (N)" count includes Tricount-locked entries. Either way, D-03 still holds.

### Deferred Ideas (OUT OF SCOPE)
- Merging spelling variants into one name (alias rules such as "Merca" = "Mercadona"). Suggestions cover this for now (D-10), so it was not requested as a feature.

(Also out of scope per the phase boundary: the Insights tab and charts, and "excluir de los gráficos" (EXP-05), both Phase 3. Writing anything to Tricount is never in scope.)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EXP-01 | List shows date, name, amount, payer, category and a badge for income/transfer | `LedgerRow` gets `nameKey` + raw Tricount category; `resolveCategory` feeds a `CategoryPill` in `ExpenseRow` (Patterns 1, 4) |
| EXP-02 | Search by name; filter by category (incl. "Sin categoría"), payer, period | Pure `filterRows` in `src/domain/filter.ts`, accent-insensitive search via `nameKey`, period via `today` argument + `Temporal.PlainDate` (Pattern 5) |
| EXP-04 | Group-by-name view, sorted by total, untagged first | `groupByName` pure helper next to `groupByMonth`; D-08 ordering (Pattern 5) |
| CAT-01 | 10 predefined categories with stable IDs | `PREDEFINED_CATEGORIES` constants with `std:` ids (Pattern 2) |
| CAT-02 | Assign a category to a name; applies to all expenses with that normalized name, incl. future | `nameRules` keyed by `nameKey`; persisted, derived at render (Patterns 1, 3) |
| CAT-03 | Per-expense override; ask "solo este / todos con este nombre" | `exceptions` keyed by entry uuid; scope radio in the sheet (D-06); reducer hygiene (Pitfalls 2, 3) |
| CAT-04 | Precedence (replaced by D-02) | `resolveCategory` with the D-02 order; REQUIREMENTS.md/ROADMAP wording edits listed in Pitfall 11 |
| CAT-05 | Suggestions via keyword rules, visibly unconfirmed | Pure `suggest(nameKey)`; table + matcher in Pattern 6 and Code Examples |
| CAT-06 | Confirm suggestions in bulk | `confirmSuggestions` reducer, review sheet (D-12), pending list excludes Tricount-locked names (Pitfall 6) |
| CAT-07 | Create/rename custom categories with a color | `customCategories` in tags; unique normalized labels; palette ids (Pattern 2, Pitfall 8) |
| CAT-08 | Delete custom with usage count and reassignment | `deleteCategory` reducer, usage count semantics (Pitfall 7) |
| STOR-01 | Tags persist in localStorage keyed by token, versioned, migrations | Zustand `persist` store `eb:tags` with `byToken`, Zod-validating `merge`, `migrate` stub + committed v1 fixture (Pattern 3) |
| STOR-02 | Export / import tags JSON | Versioned Zod file schema, no token in the file, blob download + `File.text()` import (Pattern 7, Security Domain) |
</phase_requirements>

## Summary

Phase 2 is almost entirely client-side. The only server/contract change is that the proxy projection and `shared/snapshot.ts` gain two string fields per entry (`category`, `categoryCustom`), which the Phase 1 capture shows exist on every entry (956 of 958 UNCATEGORIZED, 2 ENTERTAINMENT, 0 custom). Everything else is a pure domain layer (`nameKey`, keyword suggester, `resolveCategory`, reducers, filters, group-by-name), one new Zustand `persist` store for the user's tags, and a set of new phone-first UI pieces (category pill, bottom sheet, segmented control, filter bar, suggestion review, categories screen, export/import). No new npm package is needed: the Phase 1 stack (React 19, Zustand 5, Zod 4, Tailwind 4, Vitest 5) already covers it, and a native `<dialog>` gives the bottom sheet its focus trap, Escape handling and backdrop for free.

The model that keeps this correct is the one already sketched in `.planning/research/ARCHITECTURE.md` Pattern 5 and PITFALLS 10-12: persist only what the user authored (custom categories, name rules by `nameKey`, exceptions by entry uuid), reference categories by stable id never by label, and derive suggestions, Tricount mapping and the resolved category at render time. D-02 changes the order to Tricount category > exception > rule > suggestion > none, and D-04 makes the Tricount-to-app mapping label-driven for custom text, so the Tricount mapping must also be derived (it depends on the current custom category labels), never stored.

The real-data tuning task is measurable. A first-pass table of about 150 shop/brand/generic keywords, written for this research and evaluated locally against `.private/snapshot.json`, suggested a category for 334 of 548 distinct names (61 %) and 657 of 958 entries (69 %). The uncovered remainder is dominated by private names, one-offs and typos, which D-14 says the user tags by hand. The data also shows the names are Spanish/Catalan/Argentine slang with `+` combinations ("a+b"), emoji and typos, so the matcher must tokenize on non-letter/digit characters and support exact-token and prefix keywords (Pattern 6).

**Primary recommendation:** Build the pure domain layer first (`nameKey`, `suggest`, `resolveCategory`, reducers, filters, group-by-name) with table-driven tests; add the proxy fields with `.default('')` so old caches and the dev fixture still parse; store tags in one `eb:tags` Zustand store keyed `byToken`; build the UI on a native `<dialog>` bottom sheet with no new dependencies.

**Gate note for the orchestrator:** this is a frontend phase and no `02-UI-SPEC.md` exists (config `workflow.ui_phase` and `ui_safety_gate` are true). Run `/gsd-ui-phase 2` before planning; this research leaves visual details (palette, pill typography, sheet layout, filter-bar layout) to it.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Read Tricount `category` / `category_custom` per entry | API / Backend (proxy projection) | Browser (Zod validation of snapshot) | Raw upstream is never exposed; the projection is the only place upstream shape is read (`server/project.ts`) |
| Map Tricount enum/custom text to app category | Browser (pure domain) | — | Custom-text match depends on the user's current custom category labels, which live only in the browser (D-04) |
| Name normalization, suggestions, precedence resolution | Browser (pure domain) | — | No server state; deterministic, testable without React |
| Persist tags (rules, exceptions, custom categories) | Browser (localStorage) | — | Project constraint: no database; tags are the only irreplaceable data |
| Export / import tags file | Browser | — | File created and read on-device; nothing touches the proxy |
| Search / filter / group-by-name | Browser (pure domain + React state) | — | ~1k rows, in-memory |
| Bottom sheet, pills, filter bar, review sheet | Browser (React UI) | — | Presentation only |
| Tricount category stays authoritative / locked | Browser (resolver) | API (read-only) | The app never writes to Tricount; locking is a display rule |

## Standard Stack

### Core

No new runtime dependency. Everything below is already in `package.json`. [VERIFIED: /Users/franco.colman/Workspace/expenses-bridge/package.json]

| Library | Version | Purpose in this phase | Why |
|---------|---------|-----------------------|-----|
| zustand | 5.1.1 | New `eb:tags` persisted store (`byToken`) | Same `persist` + `createJSONStorage(() => browserStorage)` pattern as `src/state/appStore.ts` |
| zod | 4.6.7 | Persisted-tags schema, export/import file schema, snapshot fields | Already the boundary validator; Zod 4 `z.record` silently drops a `__proto__` key (checked locally) |
| react / react-dom | 19.3.1 | UI | Existing |
| tailwindcss + @tailwindcss/vite | 4.3.5 | Pills, sheet, chips | Existing; plain Tailwind, no component kit |
| vitest + jsdom + Testing Library | 5.1.2 / 31.3.0 / 16.3.3 | Tests | Existing two-project setup (node `tests/**/*.test.ts`, dom `src/**/*.dom.test.tsx`) [VERIFIED: vite.config.ts] |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Native browser APIs | — | `<dialog>`, `Intl.Collator('es')`, `Blob` + `URL.createObjectURL` + `<a download>`, `File.text()`, `crypto.randomUUID()`, `Temporal.PlainDate` | Bottom sheet, name sorting, export/import, custom category ids, period filter |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Native `<dialog>` bottom sheet | `radix-ui` 1.10.1 Dialog (shadcn route in STACK.md) | Radix gives a tested focus trap and scroll lock, but adds a dependency tree for two sheets. Native `<dialog>` is universal in the browsers the app already requires (native Temporal, D-23). Cost of native: jsdom 31 has no `showModal` (checked), so one 6-line test shim is needed. Switch to Radix only if a real-device check shows a native-dialog defect on iOS Safari. |
| One `byToken` store | One localStorage key per token (`eb:user:<token>`, ARCHITECTURE.md Pattern 6) | Per-token keys isolate tricounts but cannot use Zustand `persist` (its `name` is fixed). Single user, single tricount today (V2-05 multiple tricounts is v2), so one `eb:tags` blob keyed `byToken` is simpler and matches STACK.md's store shape. Snapshot cache stays on its own disposable key, so "never evict tags to make room" (PITFALLS 13) already holds. |

**Installation:** none. `npm install` is not part of this phase.

**Version verification:** all versions above are the pinned versions read from `package.json` this session; no package is added, so no registry check is required.

## Package Legitimacy Audit

No external packages are installed in this phase.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (none) | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 Tricount (unofficial API)
        │  GET /registry  (existing, 1 call)
        ▼
 server/project.ts ──► projects entry fields incl. NEW category, category_custom
        │  Snapshot JSON (schema 1, fields default '')
        ▼
 fetchSnapshot / useSnapshot ──► Snapshot ──► normalize() ──► Ledger.rows
                                                   │          (+ nameKey, + raw tricount {category, custom})
                                                   ▼
 ┌───────────────────────── domain (pure, no React) ──────────────────────────┐
 │ nameKey(name)   suggest(nameKey)   resolveCategory(row, tags, catalog)     │
 │   precedence: Tricount > exception > rule > suggestion > none              │
 │ filterRows(rows, filters, today)   groupByName(rows, resolved)             │
 │ tags reducers: assignName · setException · createCategory · renameCategory │
 │   recolorCategory · deleteCategory · confirmSuggestions · importTags       │
 └───────────────▲──────────────────────────────────────┬─────────────────────┘
                 │ dispatch (pure reducer)              │ derived per render (useMemo)
        useTagsStore (Zustand persist 'eb:tags')        ▼
        byToken[token] = { customCategories,       CategorizedRow[]
          nameRules, exceptions, excluded }              │
                 ▲                                       ▼
                 │                         ExpenseList (view toggle, filter bar,
   export ◄──────┤                         suggestion strip) ─► ExpenseRow + CategoryPill
   (Blob download)                                       │ tap pill
   import ──────►┘ (Zod-validated, confirm, replace)     ▼
                                           CategorySheet (<dialog>): scope radio (month view),
                                           chips, "Nueva categoría"; ReviewSheet; CategoriesScreen
```

### Recommended Project Structure

```
shared/snapshot.ts                 # + category, categoryCustom (string, default '')
server/project.ts                  # + copy value.category / value.category_custom via str()
src/domain/
  normalize.ts                     # LedgerRow + nameKey, tricount: { standard, custom }
  names.ts                         # nameKey(), labelKey()
  categories.ts                    # PREDEFINED_CATEGORIES, UNCATEGORIZED_ID, PALETTE ids, TRICOUNT_MAP
  suggest.ts                       # SUGGESTION_RULES table + suggestCategory(nameKey)
  categorize.ts                    # resolveCategory(), categorizeRows(), tricountCategoryId()
  tags.ts                          # TagsData type, EMPTY_TAGS, pure reducers
  tagsFile.ts                      # export/import schema, serializeTags(), parseTagsFile()
  filter.ts                        # filterRows(), period presets (today injected)
  list.ts                          # + groupByName() next to groupByMonth()
src/state/tagsStore.ts             # Zustand persist 'eb:tags', byToken, validating merge
src/features/expenses/
  CategoryPill.tsx  CategorySheet.tsx  FilterBar.tsx  SuggestionStrip.tsx  ReviewSheet.tsx
  NameGroupList.tsx (group-by-name view)  ExpenseList.tsx / ExpenseRow.tsx (extended)
src/features/categories/CategoriesScreen.tsx   # list, create, rename, recolor, delete flow
src/features/tags/ExportImport.tsx             # header entry points
src/ui/Sheet.tsx                               # native <dialog> wrapper (bottom sheet)
tests/domain/*.test.ts  tests/fixtures/tags.v1.json  src/**/*.dom.test.tsx
```

### Pattern 1: Persist authored facts, derive everything else

**What:** Persisted per tricount token: `customCategories`, `nameRules` (nameKey → category id), `exceptions` (entry uuid → category id), `excluded` (entry uuids, reserved for Phase 3). Derived and never stored: suggestions, the mapped Tricount category, the resolved category and its source.

**When to use:** always. Storing suggestions or the Tricount mapping would freeze them (a better keyword table or a renamed custom category would stop taking effect) and is listed as Anti-Pattern 5 in ARCHITECTURE.md.

```typescript
// Source: .planning/research/ARCHITECTURE.md Pattern 5, adapted to D-02 order
export type Source = 'tricount' | 'exception' | 'rule' | 'suggestion' | 'none';
export type Resolved = { categoryId: string; source: Source };   // categoryId may be UNCATEGORIZED_ID

export function resolveCategory(row: LedgerRow, tags: TagsData, known: ReadonlySet<string>): Resolved {
  const t = tricountCategoryId(row.tricount, tags);   // D-04, null when none
  if (t !== null) return { categoryId: t, source: 'tricount' };
  const ex = Object.hasOwn(tags.exceptions, row.id) ? tags.exceptions[row.id] : undefined;
  if (ex !== undefined && known.has(ex)) return { categoryId: ex, source: 'exception' };
  const rule = Object.hasOwn(tags.nameRules, row.nameKey) ? tags.nameRules[row.nameKey] : undefined;
  if (rule !== undefined && known.has(rule)) return { categoryId: rule, source: 'rule' };
  const s = suggestCategory(row.nameKey);
  if (s !== null) return { categoryId: s, source: 'suggestion' };
  return { categoryId: UNCATEGORIZED_ID, source: 'none' };
}
```

Dangling ids (a rule pointing to a deleted category) degrade to the next level, never throw. `Object.hasOwn` is mandatory for reads (Pitfall 9).

### Pattern 2: Stable ids, labels and colors live on the category

- Predefined: ids `std:transporte`, `std:viajes-alojamiento`, `std:ocio`, `std:regalos`, `std:supermercado`, `std:restaurantes`, `std:hogar`, `std:deporte`, `std:salud`, `std:otros` (CAT-01 lists exactly these ten names). Labels and colors are code constants, so wording fixes ship without a migration.
- Custom: id `cus:<crypto.randomUUID()>`; persisted `{ id, label, color }` where `color` is a palette id (e.g. `'rose'`), never a hex string. The `std:`/`cus:` prefixes (PITFALLS 10) make a custom id unable to collide with a predefined one, and a file import can validate the id shape with a regex.
- Reserved assignment target `UNCATEGORIZED_ID = 'none'` for an explicit "Sin categoría" (see Open Question 2). It is a valid value in `nameRules`/`exceptions` but is not a manageable category.
- Labels must be unique across predefined + custom by `labelKey` (case/accent/emoji-insensitive). This also makes the Tricount custom-text match (D-04) deterministic.

### Pattern 3: Tags store (STOR-01)

Mirror `src/state/appStore.ts` (name, version, `createJSONStorage(() => browserStorage)`, `partialize`, validating `merge`). [VERIFIED: src/state/appStore.ts:26-27 `name: 'eb:app',` / `version: 1,`]

- One store, key `eb:tags`, `version: 1`, state `{ byToken: Record<string, TagsData> }`. Token verbatim, case-sensitive (same rule as `snapshotKey`).
- `merge` validates with a Zod schema **per token entry**; an invalid entry is skipped and its raw JSON is copied to `eb:tags-backup:<token>:<epochMs>` through `browserStorage` ("never silently reset", PITFALLS storage checklist). `merge` is also called on the very first visit with `persistedState` undefined (same as `appStore`).
- `migrate: (state, version) => state` for version 1 plus a committed fixture `tests/fixtures/tags.v1.json` and a test "v1 fixture parses with the current schema" (ARCHITECTURE.md Pattern 6). Zustand's `migrate` runs only when the stored version differs from `version`. [VERIFIED: node_modules/zustand/middleware/persist.d.ts:51-54]
- Components read `useTagsStore((s) => s.byToken[token] ?? EMPTY_TAGS)` with a module-level frozen `EMPTY_TAGS`. A selector that returns a fresh object each call loops in Zustand 5 (Pitfall 12).
- Actions are thin: `set((s) => ({ byToken: { ...s.byToken, [token]: reducer(current(s, token), args) } }))`. Reducers are the pure functions in `src/domain/tags.ts`; they never mutate input.
- Only the store writes to storage (persist middleware), not React effects. `browserStorage` already swallows quota/blocked errors, so a failed write degrades to "not remembered", never a crash. [VERIFIED: src/storage/browserStorage.ts]

### Pattern 4: Pill states (D-13) from `Source`

`Resolved.source` maps one-to-one onto the pill: `suggestion` → dashed outline + "?", `rule` → solid, `tricount` → solid + Tricount marker + "desde Tricount" and non-interactive, `exception` → solid + dot, `none` → "Sin categoría" neutral. `kind !== 'expense'` rows (income, settle-up) render no pill (D-11). The pill is a `<button>` for taggable rows and a plain `<span>` for locked rows.

### Pattern 5: Filters and group-by-name are pure functions over resolved rows

```typescript
export type Filters = { query: string; categoryId: string | null; payerName: string | null; period: Period };
export function filterRows(rows: readonly CategorizedRow[], f: Filters, today: string): CategorizedRow[]
```

- Search: `nameKey(query)` is a substring of `row.nameKey` (accent/case-insensitive, same normalization as rules).
- Category filter includes the value `none` ("Sin categoría" = resolved `none`, explicit or not).
- Period: compare `row.date` / `row.month` as `'YYYY-MM-DD'` text. Presets (recommended): Todo, Este mes, Últimos 3 meses, Este año, plus one entry per month present in the data. Preset boundaries are computed from an injected `today` string with `Temporal.PlainDate.from(today).subtract({ months: 3 })`. `Temporal.Now` is never called inside the pure function (clocks are injected in this repo because fake timers do not move Temporal; STATE 01 decision).
- `groupByName(rows)`: group `kind === 'expense'` rows (D-11) by `nameKey`; display label = most frequent raw spelling (ties: newest); count = rows; total = sum of `amountMinor` over rows with `counts`; order = names whose name-level source is `none` or `suggestion` first, then the rest, each block by total descending, ties by `Intl.Collator('es')` on the label. [VERIFIED: local run, `Intl.Collator('es')` sorts `['ñu','nu','Z']` as `nu, ñu, Z`]
- Filters apply before grouping, so group totals and counts reflect the filtered rows (D-07).

### Pattern 6: Keyword suggester (CAT-05, D-10, D-14)

Table `SUGGESTION_RULES: { categoryId, keywords: string[] }[]`, order = priority (first matching category wins). Matching is on a padded token string: lower-case, accent-stripped text, tokens are maximal runs of letters/digits (`[\p{L}\p{N}]+`), re-joined with single spaces and padded with spaces. A keyword without a trailing `*` must match a whole token or token phrase (`' ' + kw + ' '` in the padded text); a keyword ending in `*` matches a token prefix (`' ' + kw` in the text). Splitting on every non-letter/digit handles `bonpreu+ametller`, `merca + fruita`, emoji and punctuation (the real list has many `a+b` names). This is stricter than substring (ARCHITECTURE.md: "bar" must not match "barcelona") and lets short words (`bp`, `bus`, `super`, `merca`) be exact-only. Keep the function pure and keyed by `nameKey`, so the strip and the group view compute suggestions per name, once.

Measured locally against the real list (not committed): a first-pass table of about 150 keywords over the 10 categories matched 334/548 names and 657/958 entries; 13 names matched more than one category, which is expected for combined names and resolved by table order. Keywords worth adding after reading the uncovered list: the `bonarea`/`bon area` spellings and Spanish/Catalan/Argentine variants for groceries and bars (`compri*`, `gelat*`/`helad*`, `sopar*`, `dinar*`, `esmorzar*`). Do not include `dia`, `pa`, `normal` (generic words that mis-fire). Beer words (`birr*`) are a product call: this research assigns them to `restaurantes` (bars), the user can retag in bulk. Keep the committed table to shop/brand names and generic words (D-14); a gated real-data test (same pattern as `tests/domain/reconcile.real.test.ts`, `describe.skipIf(!available)`) can assert a minimum coverage ratio without embedding any name.

### Pattern 7: Export / import (STOR-02)

```typescript
// Versioned envelope; no tricount token and no personal data inside
const tagsFileSchema = z.object({
  app: z.literal('expenses-bridge'),
  kind: z.literal('tags'),
  version: z.literal(1),
  exportedAt: z.string(),
  data: z.object({
    customCategories: z.array(z.object({ id: z.string().regex(/^cus:[0-9a-f-]{36}$/), label: z.string().min(1).max(40), color: z.enum(PALETTE_IDS) })).max(100),
    nameRules: z.record(z.string().max(200), z.string()),
    exceptions: z.record(z.string().max(100), z.string()),
    excluded: z.array(z.string()).default([]),
  }),
});
```

- Parse with `JSON.parse` in try/catch, then `safeParse`; reject files over a size cap (e.g. 1 MB) before parsing; reject on referential errors (a rule or exception pointing to an id that is neither predefined, `none`, nor in the file's `customCategories`). A file with a newer `version` gets a specific message ("archivo de una versión más nueva"), not a generic failure.
- Show the confirmation ("N reglas, M excepciones, K categorías") from the parsed result, then replace the current token's tags in one store action.
- Export: `Blob` + `URL.createObjectURL` + a temporary `<a download>`; put the DOM part in one tiny function (`downloadText(filename, text)`) so tests exercise `serializeTags`/`parseTagsFile` in the node project and only assert the click in a DOM test (jsdom has no `URL.createObjectURL`, checked locally). Filename `expenses-bridge-tags-<YYYY-MM-DD>.json` from an injected `today`.
- Import: `<input type="file" accept="application/json,.json">` then `File.text()`; jsdom 31 implements `File.text` (checked locally).

### Pattern 8: Bottom sheet on native `<dialog>`

One `Sheet` component wrapping `<dialog>`. Render the `<dialog>` only while the sheet is open and call `showModal()` from a ref callback, so no effect is needed to sync an `open` prop. Close on `cancel`/`close` events and on backdrop click (`event.target === dialogElement`). Styling: `fixed inset-x-0 bottom-0 m-0 w-full max-w-none rounded-t-2xl` with `backdrop:bg-black/40` and `max-h-[85dvh] overflow-y-auto`. The sheet title is the accessible name via `aria-labelledby`. Return focus to the pill is automatic with `showModal()`/`close()`.

- Test shim (add to `src/test-setup.ts`): `HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute('open', ''); }` and `close ??= function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); }`. [VERIFIED: local jsdom 31.3.0 probe: `typeof a.showModal` is `undefined`]
- Focus trapping and ESC are not exercised by jsdom; cover them in the end-of-phase human check on a real phone (iOS Safari).

### Anti-Patterns to Avoid
- **Building Tailwind classes from data** (`bg-${color}-500`): Tailwind scans source as plain text and generates only complete literal class names. Map each palette id to full literal class strings, or set a CSS custom property per palette id. [CITED: tailwindcss.com/docs/detecting-classes-in-source-files]
- **Storing labels instead of ids** (rename/delete orphans everything; PITFALLS 10).
- **Persisting suggestions or the Tricount mapping.**
- **A plain `Record` read with `rules[key]`**: `rules['constructor']` returns a function. Always `Object.hasOwn`.
- **Effects for derived state**: filters, grouping and resolved categories are `useMemo`/plain derivation, never `useEffect` + `setState`.
- **Nested interactive elements**: a group row's name toggle (expand) and its category pill are two sibling `<button>`s, not a pill inside a `<summary>`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Modal focus trap, ESC, inert background, top-layer stacking | Custom overlay div with key handlers | Native `<dialog>` + `showModal()` | Browser does it; a hand-written trap is the classic accessibility defect |
| Validating persisted tags and the import file | `typeof` checks | Zod schemas (already a dependency) | Untrusted input (file, hand-edited storage); also drops `__proto__` keys |
| Persistence plumbing | Custom load/save + subscribe | Zustand `persist` with `version`/`migrate`/`partialize`/`merge` | Already the project pattern |
| Locale sorting of names | `a < b` | `Intl.Collator('es')` | Correct ñ/accent order |
| Date arithmetic for periods | Manual month math, `new Date()` | `Temporal.PlainDate` on injected `today` | Project rule (D-23); no time-zone shifting |
| Category ids | Counters / label slugs | `crypto.randomUUID()` with `cus:` prefix | No collisions, survives renames and import |
| Unicode folding | Regex tables of accents | `normalize('NFD')` + `/\p{M}/gu` | Verified to give the 548 distinct names of D-09 |

**Key insight:** the risky parts of this phase are data-correctness rules (precedence, normalization, reducer hygiene), not UI mechanics. Put them in pure functions with table-driven tests before any component exists.

## Runtime State Inventory

Not a rename/refactor phase, but it adds fields to a persisted/cached contract, so the cache impact is recorded:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `eb:snap:<token>` holds a Snapshot validated by `snapshotSchema` (`schema: z.literal(1)`). Old cached snapshots lack `category`/`categoryCustom`. [VERIFIED: shared/snapshot.ts:6, src/storage/snapshotCache.ts:15] | Declare the two fields `z.string().default('')` so an old cache and the git-ignored `.private/snapshot.json` dev fixture still parse. Do not bump `schema`. A required field would drop the cache once and block dev fixture mode. |
| Live service config | None. Vercel env vars unchanged. | None (verified: no new env var needed; the projection change is code only). |
| OS-registered state | None. | None |
| Secrets / env vars | None. | None |
| Build artifacts | `tests/fixtures/synthetic-snapshot.json` is deep-compared with `projectRegistry(synthetic-registry.json)` [VERIFIED: tests/server/project.test.ts "deep-equals the committed synthetic snapshot"] | Add `category`/`category_custom` to the synthetic registry fixture entries and the same fields to the synthetic snapshot in the same commit, or that test fails. |

## Common Pitfalls

### Pitfall 1: Tricount custom text carries an emoji and never matches
**What goes wrong:** the upstream doc says `category_custom` is "label+emoji" (example `"Coffee ☕️"`), so an exact label compare to "Coffee" fails. [CITED: github.com/elrandar/tricount-api API.md "Categories"]
**Why it happens:** D-04 says "ignoring case, accents and surrounding spaces", which does not cover emoji.
**How to avoid:** compare with `labelKey()`: NFD, strip marks, lowercase, replace every character that is not a letter, digit or space with a space, collapse and trim. Checked locally: `labelKey('Coffee ☕️') === 'coffee'`. Keep `nameKey()` (D-09, emoji kept) a different function from `labelKey()`.
**Warning signs:** a Tricount-tagged custom entry shows "Sin categoría". Test with synthetic custom text that includes an emoji.

### Pitfall 2: "Todos" on a row that already has an exception changes nothing
**What goes wrong:** user taps a row that has an exception, chooses "Todos Merca", the rule is written but the row keeps the exception's category.
**Why it happens:** exceptions outrank rules; PITFALLS 11 says a name rule must not delete exceptions.
**How to avoid:** when "Todos" is chosen from a specific row, also delete that row's own exception. Other rows' exceptions stay (that is what an exception is). Show "N excepciones" only if the UI has room; not required by the decisions.

### Pitfall 3: Exceptions equal to the rule never get cleaned
**What goes wrong:** "Solo este" to the same category the name already resolves to leaves a dead exception that later pins the row when the rule changes.
**How to avoid:** the `setException` reducer deletes the exception when the chosen id equals the id the rule/suggestion path would give. Cover with a reducer test.

### Pitfall 4: Tricount-locked rows leak into rule counts and bulk confirm
**What goes wrong:** the "(N)" in "Todos Merca (N)", the group "untagged" status or the pending-suggestions count include rows whose Tricount category wins anyway.
**How to avoid:** compute N and pending names over rows where `source !== 'tricount'` (recommended for the discretion item in CONTEXT: show only what will actually change; D-03 holds either way). A name whose rows are all Tricount-locked is never a pending suggestion and is not "untagged" in the group view.

### Pitfall 5: Deleting a category leaves rules that resurface as suggestions
**What goes wrong:** `deleteCategory` default "Sin categoría" implemented as removing the rule makes the name fall back to a keyword suggestion (dashed pill), not "Sin categoría".
**How to avoid:** reassign to `UNCATEGORIZED_ID` (explicit none) when the target is "Sin categoría" (Open Question 2), or to the chosen category otherwise; do it for `nameRules` and `exceptions` in one reducer and one store write. Then clean exceptions that now equal their rule.

### Pitfall 6: Usage count for the delete dialog is ambiguous
**What goes wrong:** the count shows names instead of expenses, or counts Tricount-locked entries that the move cannot change.
**How to avoid:** CAT-08 says "how many expenses use it". Count rows whose resolved source is `rule` or `exception` with that id (excluding Tricount-locked ones). Also warn when entries are mapped to it only by Tricount custom text: deleting the category releases them to the next level (they stop matching), which is not a move. State that in the dialog only if such entries exist.

### Pitfall 7: Renaming or creating a custom category silently re-locks entries
**What goes wrong:** D-04 matches `category_custom` text to the live label. Creating "Coffee" later makes Tricount-tagged entries labelled "Coffee ☕️" jump to it and become locked; renaming away unlocks them.
**How to avoid:** this is the specified behavior, so keep it and test it, but enforce unique normalized labels across all categories (also blocks a custom label equal to a predefined one, e.g. "Ocio"), and never persist the match.

### Pitfall 8: Prototype keys in rule maps
**What goes wrong:** `rules['constructor']` is truthy on a plain object; `rules['__proto__'] = id` is silently not stored. A tricount entry named "constructor" is legal text. [VERIFIED: local node run: `obj['__proto__']='x'` leaves `Object.keys(obj)` empty; a computed key in a spread (`{...rules, [key]: id}`) creates an own property; Zod 4 `z.record(z.string(), z.string())` on `JSON.parse('{"__proto__":"x","constructor":"y"}')` keeps `constructor` and drops `__proto__`]
**How to avoid:** read with `Object.hasOwn`; write with spread and a computed key (never `obj[key] = v`); validate persisted and imported maps with Zod. A name that normalizes to `__proto__` is then simply untaggable by rule, which is acceptable; add one test for `constructor`.

### Pitfall 9: Zustand 5 selector returns a new reference
**What goes wrong:** `useTagsStore((s) => s.byToken[token] ?? { …empty })` or `(s) => ({ a: s.x, b: s.y })` re-renders forever / throws "Maximum update depth".
**How to avoid:** module-level constant for the empty case; select primitives or a single stable slice; use `useShallow` only if a multi-field object selector is unavoidable.

### Pitfall 10: Dynamic Tailwind color classes
See Anti-Patterns. Define the ~12-color palette once (`src/domain/categories.ts` ids + a `src/features/.../palette.ts` id → literal classes map). Dark mode: the project has no dark-mode styling yet; the UI-SPEC decides whether pills use `dark:` variants or CSS variables.

### Pitfall 11: Requirement and roadmap text must change with D-02
CAT-04 and ROADMAP success criterion 3 still state the old order. Planning must edit them (CONTEXT D-02), for example:
- CAT-04: "Precedence is always: Tricount category (locked) > per-expense exception > confirmed name rule > keyword suggestion > Sin categoría".
- ROADMAP criterion 3: "...choosing 'solo este' creates an exception that wins over the name rule, a name rule always wins over a keyword suggestion, and an entry categorized in Tricount keeps that category".
- V2-01 moves out of v2 (it is delivered here): remove or mark delivered, and update traceability.

### Pitfall 12: Snapshot contract change needs three lockstep edits
`shared/snapshot.ts`, `server/project.ts` (comment at line 41 says "no ... category" is copied; update it) and both synthetic fixtures, plus the `tests/server/project.test.ts` expectations. `scripts/capture.ts` already counts categories independently and calls `projectRegistry`, so its `snapshot.json` output gains the fields automatically on the next capture.

### Pitfall 13: iOS Safari details
Inputs below 16px font size make iOS zoom the page on focus, so the search box and the new-category input should use `text-base`. [ASSUMED] Use `dvh` units for the sheet height so the URL bar does not clip it. [ASSUMED] Safari can evict localStorage after about 7 days without a visit (STATE blocker); the export file is the mitigation, so put the export entry point where it is easy to find and consider calling `navigator.storage.persist?.()` once after the first tag write (best effort, no UI dependence). [CITED: .planning/research/PITFALLS.md Pitfall 13]

## Code Examples

### nameKey and labelKey (D-09, Pitfall 1)
```typescript
// Verified locally: gives 548 distinct names on the real list (D-09 says 559 -> 548)
export function nameKey(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
export function labelKey(label: string): string {
  return nameKey(label).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
// Use toLowerCase(), not toLocaleLowerCase(): locale-independent keys are required because
// stored rules are keyed by this string (D-09 reversibility: costly).
```

### Suggester matcher (Pattern 6)
```typescript
const padded = (key: string) => ` ${(key.match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;

export function suggestCategory(key: string): string | null {
  const text = padded(key);
  for (const { categoryId, keywords } of SUGGESTION_RULES) {
    for (const kw of keywords) {
      const hit = kw.endsWith('*') ? text.includes(` ${kw.slice(0, -1)}`) : text.includes(` ${kw} `);
      if (hit) return categoryId;
    }
  }
  return null;
}
```
The keyword literals are already accent-free lower case, so they compare directly with the `nameKey` output.

### Tricount mapping (D-04)
```typescript
// Enum values: see Standard Sources below. Unmapped values (and OTHER/UNCATEGORIZED) mean "no Tricount category".
export const TRICOUNT_MAP: Readonly<Record<string, string>> = {
  GROCERIES: 'std:supermercado',
  FOOD_AND_DRINK: 'std:restaurantes',
  TRANSPORT: 'std:transporte',
  TRAVEL: 'std:viajes-alojamiento',
  ENTERTAINMENT: 'std:ocio',
  HEALTHCARE: 'std:salud',
  RENT_AND_UTILITIES: 'std:hogar',
  // SHOPPING and INSURANCE: see Open Question 1; recommended unmapped until the user rules.
};
export function tricountCategoryId(t: { standard: string; custom: string }, tags: TagsData): string | null {
  const wanted = labelKey(t.custom);
  if (wanted !== '') {
    const hit = allCategories(tags).find((c) => labelKey(c.label) === wanted);   // predefined + custom
    if (hit) return hit.id;
  }
  return Object.hasOwn(TRICOUNT_MAP, t.standard) ? TRICOUNT_MAP[t.standard] : null;
}
```
Whether custom text is read only when `standard === 'OTHER'` is unverified on real data (0 custom entries) — see A2. The code above tries the custom label first regardless, then the enum.

### Proxy projection change
```typescript
// server/project.ts, inside entries.push({...}) (existing fields unchanged)
category: str(value.category),
categoryCustom: str(value.category_custom),
```
```typescript
// shared/snapshot.ts, inside the entries object
category: z.string().default(''),
categoryCustom: z.string().default(''),
```

### Native dialog test shim
```typescript
// src/test-setup.ts
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};
```

### Tricount category enum (source for TRICOUNT_MAP)
The upstream API documentation lists the standard entry categories:

DATA_k7Qp2xVm_START
Standard categories: `TRAVEL`, `ENTERTAINMENT`, `GROCERIES`, `HEALTHCARE`, `INSURANCE`, `RENT_AND_UTILITIES`, `FOOD_AND_DRINK`, `SHOPPING`, `TRANSPORT`, `OTHER`, `UNCATEGORIZED`
DATA_k7Qp2xVm_END

[VERIFIED: https://raw.githubusercontent.com/elrandar/tricount-api/main/API.md, downloaded and grepped this session; the doc is unofficial, so unknown values must be tolerated, which the string-typed schema and the "unmapped = none" rule already do]

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Tricount category as a low-priority suggestion (ARCHITECTURE.md, PITFALLS 23, V2-01) | Tricount category is highest precedence and locked (D-01..D-04) | CONTEXT 2026-12-30 | Resolver order, locked pill, and the "Todos"/bulk rules all skip Tricount-categorized rows |
| shadcn/Radix dialog (STACK.md) | Native `<dialog>` | This research | No dependency; needs a jsdom shim |

**Deprecated/outdated:** CAT-04's current wording and V2-01 (see Pitfall 11).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | iOS zooms on inputs under 16px and `dvh` avoids URL-bar clipping | Pitfall 13 | Minor visual defect; caught by the end-of-phase phone check |
| A2 | `category_custom` is only populated when `category` is `OTHER` (per upstream doc); real data has 0 custom entries, so custom handling is untested on live data | Code Examples (Tricount mapping) | If custom text can accompany another enum, the label-first order in the example is already the safe choice; wrong only if a custom label should lose to a standard enum |
| A3 | Beer/bar words (`birr*`) belong to `restaurantes`, and `km0` or `deli` are left unsuggested | Pattern 6 | Only suggestion quality; the user retags in bulk |
| A4 | SETTLED-status expense rows (kind `expense`, `counts` false) are taggable and appear in group-by-name with a total that excludes them | Pattern 5 | Possible mismatch with the user's expectation; real data has no SETTLED rows today (Phase 1 spike), so low impact |
| A5 | Reserving `excluded: string[]` in the v1 tags schema (no UI) avoids a Phase 3 migration; STOR-01 lists "exclusions" | Pattern 1, 7 | If the user would rather not store unused data, drop the field and add a v2 migration in Phase 3 |
| A6 | `navigator.storage.persist?.()` is best-effort and has no effect on iOS Safari tab usage | Pitfall 13 | None (optional) |

## Open Questions

1. **How should Tricount `SHOPPING` and `INSURANCE` (and `OTHER` without custom text) map to our categories?**
   - What we know: D-04 requires a fixed table; GROCERIES, FOOD_AND_DRINK, TRANSPORT, TRAVEL, ENTERTAINMENT, HEALTHCARE and RENT_AND_UTILITIES have an obvious target. A mapped value locks the row (D-03), so a wrong mapping cannot be fixed in the app.
   - What's unclear: SHOPPING could be hogar, regalos or otros; INSURANCE has no category (salud/hogar/transporte/otros).
   - Recommendation: leave SHOPPING, INSURANCE and OTHER unmapped (the app's own tagging decides), and let the user add them later by editing one table line. Needs a user ruling to map them.
   - **RESOLVED (2026-12-30): CONTEXT D-15** — leave unmapped.

2. **Should "Sin categoría" be an explicit, assignable choice?**
   - What we know: CAT-08 moves deleted-category expenses to a chosen target "(default Sin categoría)"; D-12 handles a wrong suggestion by picking another category; D-06 offers "Solo este" in the sheet.
   - What's unclear: without an explicit `none` value, "solo este → Sin categoría" cannot override a rule or suggestion, and deleting a category would let suggestions resurface (Pitfall 5).
   - Recommendation: add the reserved id `none` as a valid assignment target shown as the first chip "Sin categoría" in the sheet and as a default in the delete dialog. Needs a user ruling because it adds a visible choice not in the decisions.
   - **RESOLVED (2026-12-30): CONTEXT D-16** — explicit `none` chip, default delete target.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node 26 (native Temporal) | tests, dev server, build | ✓ via nvm | v26.15.1 (`.nvmrc` is `26`) | — |
| Node default shell | — | ✗ for this project | v24.19.0 has no `Temporal` (`typeof Temporal` is `undefined`) | `source ~/.nvm/nvm.sh && nvm use 26` before `npm test` |
| Vitest suite baseline | regression gate | ✓ | 18 files, 256 tests passed on Node 26.15.1 this session | — |
| `.private/snapshot.json` | keyword tuning, real-data coverage test | ✓ locally | 958 entries, 548 distinct names | Real-data test skips on a clean checkout (`describe.skipIf`) |
| Real device (iPhone Safari) | native `<dialog>`, file download/import, localStorage | not testable by an agent | — | End-of-phase human check (`human_verify_mode: end-of-phase`) |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** default shell Node (use nvm 26).

## Security Domain

`security_enforcement` is enabled (ASVS level 1, block on high). The Validation Architecture section is omitted because `workflow.nyquist_validation` is `false`.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No accounts; allowlisted proxy is the gate (unchanged) |
| V3 Session Management | no | — |
| V4 Access Control | no | Proxy unchanged except two projected string fields |
| V5 Input Validation | yes | Zod for the import file, the persisted blob and the snapshot fields; size cap and referential checks on import |
| V6 Cryptography | no | `crypto.randomUUID()` only for ids |
| V12 Files and Resources (client-side import) | yes | Accept only `.json`, size cap, no eval, parse in try/catch, never write to disk beyond the user-initiated download |
| V14 Configuration / Privacy | yes | Export file carries no token and no names of people; public repo keeps only brand names in the keyword table and synthetic fixtures (D-14, `check:staged` hook) |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Stored XSS via category label, expense name, import file text | Tampering | Render as React text nodes only; no `dangerouslySetInnerHTML` (Phase 1 T-01-08 pattern). Test a label like `<img src=x onerror=alert(1)>` |
| Malicious or corrupted import file (huge, deep, wrong types, prototype keys) | Tampering / DoS | Size cap, Zod schema with max lengths and array caps, `z.record` drops `__proto__`, reject dangling references |
| Import overwrites good tags | Tampering | Explicit confirmation with counts before replace; consider keeping the previous tags in `eb:tags-backup:<token>:<ts>` for one undo |
| Leaking the share token in the export file | Information disclosure | Omit the token from the file; import applies to the currently open tricount |
| Real merchant/people names committed to the public repo | Information disclosure | Brand/generic words only in the table and tests; real-data test asserts ratios without printing names; `.private/` stays git-ignored |
| localStorage tampering (hand edit) | Tampering | Validating `merge` per token, invalid entries backed up not trusted |

## Sources

### Primary (HIGH confidence)
- This repo, read this session: `package.json`, `vite.config.ts`, `tsconfig.app.json`, `biome.json`, `shared/snapshot.ts`, `server/project.ts`, `src/domain/normalize.ts`, `src/domain/list.ts`, `src/state/appStore.ts`, `src/storage/browserStorage.ts`, `src/storage/snapshotCache.ts`, `src/data/*`, `src/features/expenses/*`, `src/App.tsx`, `src/i18n/es.ts`, `tests/server/project.test.ts`, `tests/domain/reconcile.real.test.ts`, `scripts/capture.ts`.
- `.planning/phases/02-categorize-expenses/02-CONTEXT.md`, `.planning/REQUIREMENTS.md`, `.planning/STATE.md`, `.planning/research/ARCHITECTURE.md` (Pattern 5/6), `.planning/research/PITFALLS.md` (10-13, 23), `01-SPIKE.md` section 6.
- Local probes this session: Vitest baseline run (256 pass on Node 26.15.1); jsdom 31.3.0 lacks `showModal` and `URL.createObjectURL`, has `File.text`; Zod 4.6.7 record `__proto__` behavior; `Intl.Collator('es')`; NFD normalization giving 548 names; keyword table coverage run on `.private/snapshot.json`.
- https://github.com/elrandar/tricount-api (`API.md`, raw file downloaded and grepped): category enum, `category_custom` "label+emoji".
- https://tailwindcss.com/docs/detecting-classes-in-source-files (dynamic class names).

### Secondary (MEDIUM confidence)
- `node_modules/zustand/middleware/persist.d.ts` option docs for `migrate` and `merge`.

### Tertiary (LOW confidence)
- iOS Safari input-zoom and `dvh` behavior (training knowledge, A1).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, no new packages; versions read from `package.json`.
- Architecture: HIGH, follows the project's own ARCHITECTURE.md/PITFALLS plus code read this session.
- Pitfalls: HIGH for the data-model ones (verified locally); MEDIUM for iOS/native-dialog behavior (needs the end-of-phase device check).

**Research date:** 2026-12-30
**Valid until:** 2027-01-29 (stable stack; the unofficial Tricount API shape could drift sooner)
