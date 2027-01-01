# Requirements: Expenses Bridge

**Defined:** 2026-12-29
**Core Value:** Paste the Tricount link and immediately see up-to-date, categorized spending — no manual export.

## v1 Requirements

### Data access (proxy + fetch)

- [x] **DATA-01**: User can paste a Tricount sharing link (`https://tricount.com/t…`) or bare token; the app extracts and validates the token and remembers it
- [x] **DATA-02**: App loads the tricount's expenses live through a Vercel proxy (`GET /api/tricount?token=`) — no manual export. The proxy's only write is the category change of SYNC-07
- [x] **DATA-03**: Proxy only serves tokens listed in a server-side allowlist env var; any other token is rejected
- [x] **DATA-04**: Proxy authenticates to Tricount with server-side credentials (app UUID + device token from a one-time local registration script), reuses the session and re-logs in once on expiry; no credentials reach the browser
- [x] **DATA-05**: Proxy returns a slim, validated projection (date, description, amount, type, status, payer, members) rather than the raw upstream payload
- [x] **DATA-06**: When Tricount rejects the client version (HTTP 422), rate-limits (429) or is down, the user sees a clear Spanish error, and the last successfully loaded data is still shown
- [x] **DATA-07**: The Tricount User-Agent is configurable via env var so a 422 is fixed without a code change
- [x] **DATA-08**: User can refresh manually and sees when data was last updated
- [x] **DATA-09**: Only normal expenses count as spending; settle-ups between members never count; income entries are excluded with a visible "N ingresos excluidos" count
- [x] **DATA-10**: Totals match the Tricount app to the cent (integer-cent math; dates bucketed from the date string, never via timezone conversion)

### Expenses tab

- [x] **EXP-01**: User sees the list of expenses with date, name, amount, who paid, category and a badge for income/transfer entries
- [x] **EXP-02**: User can search by name and filter by category (including "Sin categoría"), period and amount range~~, payer~~ from a bottom filter sheet — Payer filter dropped 2026-12-31 by user decision (quick 261231-rlg); the payer still shows on every row; amount range and filter sheet added in Phase 03.1 (D-01, D-06)
- [x] **EXP-03**: User can sort by date ~~or amount~~ — Sort by amount dropped 2026-12-31 by user decision (quick 261231-qjx); the list is always newest first
- [x] **EXP-04**: ~~User can switch to a group-by-name view (sorted by total, untagged first) for fast tagging~~ — Dropped 2026-12-30 by user decision (quick 261230-olv)
- [ ] **EXP-05**: ~~User can mark a single expense "excluir de los gráficos"; excluded expenses are left out of insights with a visible count~~ — Deferred 2026-12-31 by user decision (Phase 3 D-01); revisit once the insights have been used

### Categorization

- [x] **CAT-01**: App ships Tricount's 10 built-in categories as its predefined categories, 1-to-1, labelled with their codes (GROCERIES, FOOD_AND_DRINK, TRANSPORT, TRAVEL, ENTERTAINMENT, HEALTHCARE, RENT_AND_UTILITIES, SHOPPING, INSURANCE, OTHER); no mapping table (D-22)
- [x] **CAT-02**: "Todos con este nombre" writes the chosen category to every expense with that normalized name in Tricount now, overwriting existing categories; future expenses with that name get it as a suggestion (SYNC-03), never through a stored rule
- [x] **CAT-03**: User can override the category of a single expense; when changing a category the app asks "solo este / todos con este nombre"
- [x] **CAT-04**: Precedence is the category stored in Tricount (editable in the app) > the most used Tricount category among expenses with the same name > keyword suggestion > Sin categoría
- [x] **CAT-05**: App suggests a category for untagged names via keyword rules; suggestions are visibly marked as unconfirmed and used by insights until confirmed
- [x] **CAT-06**: User can confirm suggestions in bulk
- [x] **CAT-07**: User can create and rename custom categories; the color comes from the fixed palette, chosen from the label; recolor is removed
- [x] **CAT-08**: User can delete a custom category; the app shows how many expenses use it and rewrites them in Tricount to a chosen category (default Sin categoría). Predefined categories cannot be deleted

### Sync (Phase 02.1)

- [x] **SYNC-01**: A confirmed category choice for an expense is written to Tricount (`category` / `category_custom`) and read back from Tricount; Tricount is the only record of an expense's category, so both partners see the same categories on every device and in the Tricount app
- [x] **SYNC-02**: "Solo este" writes one expense; "Todos con este nombre" writes every expense with that normalized name now (overwriting existing categories); there are no stored name rules or exceptions
- [x] **SYNC-03**: An expense with no category is suggested the most used Tricount category among expenses with the same normalized name, then the keyword suggestion, then Sin categoría; suggestions are never written without confirmation
- [x] **SYNC-04**: The user can push their existing local tags (confirmed name rules and exceptions) to Tricount once, after a preview and confirmation; after success the local rules and exceptions are removed
- [x] **SYNC-05**: Custom categories are derived from `category_custom` text on Tricount expenses; their color is chosen from the palette by label; renaming or deleting one rewrites every expense that uses it after showing the count
- [x] **SYNC-06**: A single write is optimistic with rollback and a Spanish error; bulk writes run in a progress sheet paced under Tricount's rate limit with a final result and retry; there is no offline queue
- [x] **SYNC-07**: The proxy write path accepts only category changes on existing expenses of an allowlisted tricount and forwards no arbitrary path, method or field

### Persistence

- [x] **STOR-01**: Expense categories live in Tricount; localStorage, keyed by tricount token with a schema version and migrations, keeps only device data (a custom category not yet used on an expense, exclusions, and the legacy rules and exceptions until the one-time push)
- [x] **STOR-02**: ~~User can export their tags (categories + assignments) to a JSON file and import one — for backup and to copy tagging to the partner's device~~ — Dropped 2026-12-30 by user decision (quick 261230-olv)

### Insights tab

- [x] **INS-01**: User sees monthly spending for a chosen year as horizontal bars, one per month Jan-Dec in one colour with the amount at the bar end, can add a second year to compare, and taps a month for its category breakdown; empty months show as zero — stacked-by-category bars and the legend replaced in Phase 03.1 (D-11, D-12, D-13)
- [x] **INS-02**: User sees spending by category as ranked bars with totals and share
- [x] **INS-03**: User sees spending by who paid ("Pagado por") in two fixed payer colors: a pie with a legend of share and amount, and a per-month chart for the year chosen in Gasto por mes — ink / hatch and the split bar replaced in Phase 03.1 (D-19, D-20, D-21)
- [x] **INS-04**: User can filter insights by a start and end date (calendar pickers; either may be left empty), by category and by an amount range, from a filter button next to the Total — the date range replaced the presets 2026-12-31 by user decision (quick 261231-qjx, D-05); amount range and filter sheet added in Phase 03.1 (D-01, D-06)
- [x] **INS-05**: User sees the monthly average (full months only) and the median next to it
- [x] **INS-06**: User sees month-over-month change for the latest full month
- [x] **INS-07**: User sees a year-over-year comparison of the same months across years
- [x] **INS-08**: User sees top expense names and the biggest single expenses for the selected filters
- [x] **INS-09**: User can click a category or month to jump to the matching expenses in the Expenses tab
- [x] **INS-10**: All amounts and dates are formatted es-ES (e.g. "12.345,50 €"), the whole UI is in Spanish, charts read well in light and dark mode, and a header button switches between system, light and dark (Phase 03.1, D-22)

## v2 Requirements

- ~~**V2-01**: Use the Tricount-native category as an extra suggestion source (once confirmed populated in real data)~~ Moved into Phase 2 in a stronger form (CONTEXT D-01..D-04): an entry's Tricount category is read through the proxy and shown locked, at the top of the CAT-04 precedence.
- **V2-02**: Net income refunds against category spending
- **V2-03**: Category-level "no incluir en promedios"
- **V2-04**: "My share" view (from allocations) as an alternative to who paid
- **V2-05**: Multiple tricounts
- **V2-06**: CSV export of insights

## Out of Scope

| Feature | Reason |
|---------|--------|
| Writing anything to Tricount except expense categories (adding, editing or deleting expenses, amounts, members) | The proxy writes only `category`/`category_custom` of existing expenses (D-15) |
| Shared custom-category colors (recolor) | Tricount stores no color; the color derives from the label (D-12) |
| Budgets / goals | Not the problem being solved |
| AI categorization | Keyword suggestions + name rules are enough at this size |
| User-editable rule engine | Name rules were removed in Phase 02.1; "Todos" writes now and suggestions cover future expenses |
| Recurring-expense detection, split transactions, multi-currency UI | Not needed for a two-person EUR tricount |
| Auto-detected outliers | Explicit per-expense exclusion instead; auto-detection hides data silently |
| Mortgage / down-payment tracking | Lives in the "Pagos y gastos" artifact, not here |
| User accounts / login | Two known users; the allowlisted proxy is the gate |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| DATA-01 | Phase 1 | Complete |
| DATA-02 | Phase 1, revised in 02.1 | Complete |
| DATA-03 | Phase 1 | Complete |
| DATA-04 | Phase 1 | Complete |
| DATA-05 | Phase 1 | Complete |
| DATA-06 | Phase 1 | Complete |
| DATA-07 | Phase 1 | Complete |
| DATA-08 | Phase 1 | Complete |
| DATA-09 | Phase 1 | Complete |
| DATA-10 | Phase 1 | Complete |
| EXP-01 | Phase 2 | Complete |
| EXP-02 | Phase 2, revised in 03.1 | Complete |
| EXP-03 | Phase 1 | Complete |
| EXP-04 | Phase 2 | Dropped (quick 261230-olv) |
| EXP-05 | Phase 3 | Deferred (D-01) |
| CAT-01 | Phase 2, revised in 02.1 | Complete |
| CAT-02 | Phase 2, revised in 02.1 | Complete |
| CAT-03 | Phase 2 | Complete |
| CAT-04 | Phase 2, revised in 02.1 | Complete |
| CAT-05 | Phase 2 | Complete |
| CAT-06 | Phase 2 | Complete |
| CAT-07 | Phase 2, revised in 02.1 | Complete |
| CAT-08 | Phase 2, revised in 02.1 | Complete |
| STOR-01 | Phase 2, revised in 02.1 | Complete |
| STOR-02 | Phase 2 | Dropped (quick 261230-olv) |
| SYNC-01 | Phase 02.1 | Complete |
| SYNC-02 | Phase 02.1 | Complete |
| SYNC-03 | Phase 02.1 | Complete |
| SYNC-04 | Phase 02.1 | Complete |
| SYNC-05 | Phase 02.1 | Complete |
| SYNC-06 | Phase 02.1 | Complete |
| SYNC-07 | Phase 02.1 | Complete |
| INS-01 | Phase 3, revised in 03.1 | Complete |
| INS-02 | Phase 3 | Complete |
| INS-03 | Phase 3, revised in 03.1 | Complete |
| INS-04 | Phase 3, revised in 03.1 | Complete |
| INS-05 | Phase 3 | Complete |
| INS-06 | Phase 3 | Complete |
| INS-07 | Phase 3 | Complete |
| INS-08 | Phase 3 | Complete |
| INS-09 | Phase 3 | Complete |
| INS-10 | Phase 3, revised in 03.1 | Complete |

**Coverage:**
- v1 requirements: 42 total
- Mapped to phases: 42
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-29*
*Last updated: 2027-01-01 after Phase 03.1 execution*
