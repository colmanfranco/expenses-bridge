# Requirements: Expenses Bridge

**Defined:** 2026-12-29
**Core Value:** Paste the Tricount link and immediately see up-to-date, categorized spending — no manual export.

## v1 Requirements

### Data access (proxy + fetch)

- [x] **DATA-01**: User can paste a Tricount sharing link (`https://tricount.com/t…`) or bare token; the app extracts and validates the token and remembers it
- [x] **DATA-02**: App loads the tricount's expenses live through a read-only Vercel proxy (`GET /api/tricount?token=`) — no manual export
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
- [x] **EXP-02**: User can search by name and filter by category (including "Sin categoría"), payer and period
- [x] **EXP-03**: User can sort by date or amount
- [x] **EXP-04**: ~~User can switch to a group-by-name view (sorted by total, untagged first) for fast tagging~~ — Dropped 2026-12-30 by user decision (quick 261230-olv)
- [ ] **EXP-05**: User can mark a single expense "excluir de los gráficos"; excluded expenses are left out of insights with a visible count

### Categorization

- [x] **CAT-01**: App ships 10 predefined categories with stable IDs (transporte, viajes y alojamiento, ocio, regalos, supermercado, restaurantes, hogar, deporte, salud, otros)
- [x] **CAT-02**: User can assign a category to an expense name; it applies to every expense with that (normalized) name, including future ones
- [x] **CAT-03**: User can override the category of a single expense; when changing a category the app asks "solo este / todos con este nombre"
- [x] **CAT-04**: Precedence is always: Tricount category (locked) > per-expense exception > confirmed name rule > keyword suggestion > Sin categoría
- [x] **CAT-05**: App suggests a category for untagged names via keyword rules; suggestions are visibly marked as unconfirmed and used by insights until confirmed
- [x] **CAT-06**: User can confirm suggestions in bulk
- [x] **CAT-07**: User can create and rename custom categories (with a color)
- [x] **CAT-08**: User can delete a custom category; the app shows how many expenses use it and moves them to a chosen category (default Sin categoría). Predefined categories cannot be deleted

### Persistence

- [x] **STOR-01**: Categories, name rules, exceptions and exclusions persist in localStorage, keyed by tricount token, with a schema version and migrations
- [x] **STOR-02**: ~~User can export their tags (categories + assignments) to a JSON file and import one — for backup and to copy tagging to the partner's device~~ — Dropped 2026-12-30 by user decision (quick 261230-olv)

### Insights tab

- [ ] **INS-01**: User sees monthly spending as stacked bars by category, with a legend toggle to hide categories; empty months show as zero
- [ ] **INS-02**: User sees spending by category as ranked bars with totals and share
- [ ] **INS-03**: User sees spending by who paid ("Pagado por")
- [ ] **INS-04**: User can filter insights by period presets (this month, last 3/6/12 months, this year, all, custom) and by category
- [ ] **INS-05**: User sees the monthly average (full months only) and the median next to it
- [ ] **INS-06**: User sees month-over-month change for the latest full month
- [ ] **INS-07**: User sees a year-over-year comparison of the same months across years
- [ ] **INS-08**: User sees top expense names and the biggest single expenses for the selected filters
- [ ] **INS-09**: User can click a category or month to jump to the matching expenses in the Expenses tab
- [ ] **INS-10**: All amounts and dates are formatted es-ES (e.g. "12.345,50 €"), the whole UI is in Spanish, and charts read well in light and dark mode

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
| Synced tags between devices | User chose browser-only storage; export/import file covers backup and copying |
| Writing to Tricount (add/edit expenses) | Read-only app; keeps the proxy safe and avoids joining the tricount |
| Budgets / goals | Not the problem being solved |
| AI categorization | Keyword suggestions + name rules are enough at this size |
| User-editable rule engine | Name rules + exceptions cover it; complexity not justified |
| Recurring-expense detection, split transactions, multi-currency UI | Not needed for a two-person EUR tricount |
| Auto-detected outliers | Explicit per-expense exclusion instead; auto-detection hides data silently |
| Mortgage / down-payment tracking | Lives in the "Pagos y gastos" artifact, not here |
| User accounts / login | Two known users; the allowlisted proxy is the gate |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| DATA-01 | Phase 1 | Complete |
| DATA-02 | Phase 1 | Complete |
| DATA-03 | Phase 1 | Complete |
| DATA-04 | Phase 1 | Complete |
| DATA-05 | Phase 1 | Complete |
| DATA-06 | Phase 1 | Complete |
| DATA-07 | Phase 1 | Complete |
| DATA-08 | Phase 1 | Complete |
| DATA-09 | Phase 1 | Complete |
| DATA-10 | Phase 1 | Complete |
| EXP-01 | Phase 2 | Complete |
| EXP-02 | Phase 2 | Complete |
| EXP-03 | Phase 1 | Complete |
| EXP-04 | Phase 2 | Dropped (quick 261230-olv) |
| EXP-05 | Phase 3 | Pending |
| CAT-01 | Phase 2 | Complete |
| CAT-02 | Phase 2 | Complete |
| CAT-03 | Phase 2 | Complete |
| CAT-04 | Phase 2 | Complete |
| CAT-05 | Phase 2 | Complete |
| CAT-06 | Phase 2 | Complete |
| CAT-07 | Phase 2 | Complete |
| CAT-08 | Phase 2 | Complete |
| STOR-01 | Phase 2 | Complete |
| STOR-02 | Phase 2 | Dropped (quick 261230-olv) |
| INS-01 | Phase 3 | Pending |
| INS-02 | Phase 3 | Pending |
| INS-03 | Phase 3 | Pending |
| INS-04 | Phase 3 | Pending |
| INS-05 | Phase 3 | Pending |
| INS-06 | Phase 3 | Pending |
| INS-07 | Phase 3 | Pending |
| INS-08 | Phase 3 | Pending |
| INS-09 | Phase 3 | Pending |
| INS-10 | Phase 3 | Pending |

**Coverage:**
- v1 requirements: 35 total
- Mapped to phases: 35
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-29*
*Last updated: 2026-12-29 after initial definition*
