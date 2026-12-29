# Feature Research

**Domain:** Personal shared-expense categorization and spending insights (two-person Tricount, read-only, browser-storage, Spanish UI)
**Researched:** 2026-12-29
**Confidence:** MEDIUM. The product patterns come from the Monarch, Copilot, Tricount, Splitwise and YNAB docs. Vendor docs are thin on several details, flagged below. The Tricount entry model comes from the reverse-engineered `API.md`, an unofficial source.

## Scope Frame

This is not a budgeting app. It is a read-only lens over one two-person Tricount (about 900 expenses, EUR, mostly 50/50). The product category it borrows from is "transaction categorization and spend reports" (Monarch, Copilot, Spendee, Tricount Insights). Most of that category exists to cope with bank-feed noise, budgets, accounts, goals and net worth, and none of that applies here. What matters is the narrow loop that makes those apps useful: **tag, see where money goes, find the outliers.**

What the reference products actually offer, as found in research:

| Product | Categorization | Insights |
|---------|----------------|----------|
| Tricount (current) | Fixed category list plus custom categories with an emoji (API: `category` + `category_custom`). Set per expense. | "Insights": a single pie chart by category, opened from the menu. Its help page mentions no filters, no per-person view, no periods. Verified: help.tricount.com. |
| Splitwise Pro | Fixed categories. | "Spending by category" charts behind the paywall. Reviewers complain the charts are not drillable and that it is unclear whether totals mean "group spent" or "I spent". Whether it has a monthly view is unconfirmed. |
| Monarch | Rules by merchant and amount, with an "update existing transactions" checkbox. A review queue. Default categories can be disabled but not deleted. | Category, merchant and time reports with period filters. |
| Copilot | Rule from a manual edit (by name or bank category), applied to past and future transactions and not undoable. Bulk edit with multi-select and "Select all". An "excluded transactions" concept. Recurring-merchant view. | Spending by category, merchant, time. |
| YNAB / Spendee | Category-first budgeting. | Reports by category and time. Budgets are the core, which is out of scope here. |

The gap this app fills is that Tricount Insights is one pie chart with no time, payer or filter dimension. Everything the user's "Pagos y gastos" artifact does beyond that (monthly trend, averages, top places, biggest expenses, by payer) is the differentiator relative to Tricount itself.

## Feature Landscape

### Table Stakes (Users Expect These)

#### A. Categorization

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Category assignment by expense **name** (concepto), applied to all matching expenses including future ones | Core rule pattern in Monarch and Copilot ("rule from this edit"). The user's artifact already does it. | MEDIUM | Key on a **normalized** name (trim, lowercase, strip accents, collapse whitespace) so "Merca", "merca " and "Mérca" collapse together. Store the rule as `normalizedName -> categoryId`. Compute each expense's category at read time. Never write a category onto each expense. Then new expenses, retags and renames are all free and retroactive. |
| Per-expense exception (override one expense without touching the rule) | The artifact has it. Monarch and Copilot rules also coexist with manual edits. | LOW | Store `expenseId -> categoryId` (Tricount entry UUIDs are stable). Include a visible "volver a la regla del nombre" action to clear the exception. |
| Deterministic precedence | Without it users cannot predict what they see. | LOW | exception > confirmed name rule > keyword suggestion (unconfirmed) > "Sin categoría". The UI must show which of the four states an expense is in. |
| Predefined category list (10 seeded from the artifact) | Every reference product ships defaults. | LOW | Give all categories (predefined and custom) a stable ID. The label is just data. |
| Custom category create / rename / delete | Tricount, Monarch, Copilot and YNAB all allow it. | MEDIUM | Behaviours are in "Category lifecycle" below. This is where most of the subtle bugs are. |
| Keyword-based auto-suggestions, clearly marked as unconfirmed | The user asked for it. Monarch and Copilot both show "to review" states. | MEDIUM | Seed dictionary of Spanish keywords (Merca, Nafta, Ametller...). Match on normalized substring or word. Suggestions are never persisted as rules until confirmed. Insights include them until confirmed, as PROJECT.md requires. Mark them visually (dashed or muted chip) so users know what is real. |
| Bulk confirm of suggestions **grouped by name** | Copilot and Monarch offer bulk edit and review queues. With about 900 expenses and probably 100-200 distinct names, per-expense confirming is unusable. | MEDIUM | List suggestion groups with count and total, sorted by total (or count) descending. Offer per-row accept, per-row change category, and "Confirmar todas". Confirming writes name rules only. |
| "Sin categoría" as an explicit, filterable state | Every categorizer has an uncategorized bucket. Tricount itself has `UNCATEGORIZED`. | LOW | It is a first-class slice in the charts, not hidden. Otherwise totals silently disagree with reality. |
| Rule precedence stays correct when categories change | See the lifecycle section. | LOW | A byproduct of stable IDs plus derived categories. |

#### B. List UX

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Text search over description | Baseline for any transaction list. | LOW | Search the normalized name. Also match the amount as a string if cheap. |
| Filters: category (including Sin categoría), payer, period | Needed for tagging workflows and for drill-down. | LOW | The same period/category/payer filter model should drive both the list and Insights. Build it once as shared state. |
| **Untagged-first** workflow | The tagging job is the main task at first use. The artifact does this. Monarch and Copilot make "needs review" the home screen. | LOW | Default sort or toggle "Sin categoría primero". Show progress: "N nombres sin categoría, X% del gasto categorizado". The progress indicator is cheap and keeps users going. |
| Group-by-name view for tagging | Tagging one name at a time beats tagging 900 rows. | MEDIUM | A "Nombres" tab or toggle showing each distinct name with its count, total, current category and a category picker. Likely the main tagging surface, with the flat list as the reference/exception surface. |
| Sort by date and by amount | Baseline. Finding the biggest expenses needs it. | LOW | |
| Show type badge for non-expense entries | Tricount entries include `INCOME` and `BALANCE`. Hiding them makes the list disagree with Tricount. | LOW | See "Refunds, income, reimbursements" below. |
| Manual refresh with "last updated" and a clear error state | The core value is live data, and the upstream API is unofficial and fragile (422 "update your app", expired session). | LOW | Show a human error in Spanish. Keep the last successful data visible. |

#### C. Insights

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Spending by category for the selected period, with total, share % and count | The one thing Tricount Insights already does. The floor. | LOW | Prefer a **ranked horizontal bar list** with share %, not only a pie. With 10 or more categories, pies are unreadable. A small donut as accent is optional. |
| Monthly trend (stacked bars by category) | The artifact has it. Splitwise and Monarch charts are all time-based. | MEDIUM | Months on the x-axis and categories as series. Legend click toggles a series (important for outliers, see below). Zero-spend months must still appear so the axis is continuous. |
| Spending by who paid | The user's explicit decision. | LOW | Total paid per member. Also split by month and category if a filter is active. Label it clearly "Pagado por" and never "gastado por". Splitwise reviewers complained about exactly this ambiguity. |
| Period filter with presets | Every report in the reference apps has one. | LOW | Este mes, mes pasado, últimos 3/6/12 meses, este año, todo, rango personalizado. |
| Category filter that narrows the other charts | Requested in PROJECT.md. | LOW | |
| Monthly average per category | The artifact has it. Part of "what's normal for us". | LOW | Careful with the denominator. See the pitfalls below. |
| Biggest expenses list | The artifact has it. The natural companion to outlier handling. | LOW | Top N by amount for the period, with category and payer, and click-through to the row. |
| Top places / names | The artifact has "top places". | LOW | Group by normalized name (the name is the merchant here). Offer total and count, since "Merca" might be 100 small purchases while "Alquiler" is 12 large ones. |
| Drill-down from chart to the filtered list | Splitwise reviewers explicitly asked for this. Basic "why is this bar so high?" analysis needs it. | MEDIUM | A click on a category or month sets the shared filters and opens the list. Cheap if filter state is shared. Painful if bolted on later. |
| Exclude `BALANCE` (reimbursement) entries from spending | They are transfers between members, not spending. Counting them is a correctness bug. | LOW | See below. |
| Persistence of tags in the browser, keyed by token | PROJECT.md decision. | LOW | Also handle storage version and schema migrations, since the tag model will change. |

### Differentiators (Competitive Advantage)

Relative to Tricount's own Insights and to Splitwise's category chart. None of these are required, but all are cheap and match what the user wants.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Rule-by-name + exception + suggestion** triple (versus Tricount's per-expense categories) | Tag "Merca" once and about 150 expenses are done, including future ones. Tricount has no equivalent. | MEDIUM | This is the headline differentiator. It is the artifact's proven model. |
| **Exclude from insights** flag, per expense, and "ocultar categoría de gráficos" | The recommended handling of one-offs like the 2,450 € expense (see "Outliers"). Copilot has an "excluded transactions" feature, and the pattern is widely requested elsewhere. | LOW | Store `excluded: Set<expenseId>`. Excluded rows stay in the list with a badge and are skipped by all totals and averages. Show the count: "2 gastos excluidos". |
| Median alongside the average | A mean skewed by one big expense misleads. | LOW | Show "promedio" and "mediana mensual" side by side per category. |
| Coverage indicator ("92 % del gasto categorizado, 8 % sugerido") | Tells the user how much to trust the charts. | LOW | Distinguishes confirmed from suggested from none. |
| Month-over-month delta per category | "Supermercado +18 % vs. mes anterior" gets from chart-reading to insight. | LOW-MEDIUM | A small badge next to each category in the ranked list. Defer if time is short. |
| Use Tricount's own `category` as a suggestion source | The API returns `category` (TRAVEL, GROCERIES, TRANSPORT, ...) and `category_custom` on each entry. If the couple ever set them in the Tricount app, free signal. | LOW | **Needs verification** that the proxy payload contains it and that the data is not all `UNCATEGORIZED`. Lowest-priority suggestion tier: below the user's rules, below keywords. LOW-MEDIUM confidence. |
| Payer view by category and by month (not just a total) | "Who pays for what" is more interesting than "who paid more". | LOW | A grouped bar per category. Falls out of the shared filter and aggregation code. |
| Heat of "uncategorized spend" nag, ordered by total | Surfaces the highest-value names to tag first. | LOW | The sort order of the tagging queue by total amount, not alphabetically. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Budgets / limits / alerts (YNAB, Monarch, Spendee core) | "Insights apps all have budgets." | Needs targets, rollover and notifications. A whole second product, and not what was asked. | Monthly average per category gives a reference baseline. |
| Writing to Tricount (edit, add, delete, recategorize at source) | "While I'm tagging, update Tricount too." | Breaks the read-only guarantee that keeps the proxy safe. Unofficial API risk and write permissions. | Keep tags local. |
| Syncing tags between the two devices | "My partner should see my tags." | Needs a backend and a database. User explicitly chose browser-only. | Optionally a tiny "export/import tags" later (see Deferred). |
| User-editable keyword rules (regex, amount conditions, "contains X and amount > Y") | Monarch and Copilot rules support conditions. | Name-based tagging already serves as the user's rule engine. A second rule system doubles the precedence and UI surface. | Seed keyword dictionary in code. The user tags by name. |
| Reimbursement / balance / "who owes whom" views | The artifact has a balance. Splitwise and Tricount do this natively. | PROJECT.md excludes it. Tricount already does it well. | Link out to Tricount. |
| Multi-tricount switching | Natural extension. | Out of scope per PROJECT.md. | Storage already keyed by token. |
| Multi-currency conversion UI | Tricount supports foreign currency (`amount_local`, `exchange_rate`). | Two people in EUR. Showing both currencies adds a column, a toggle and rounding questions. | Use the converted `amount` as given. Maybe show the local amount as a tooltip. |
| Recurring / subscription detection | Copilot, Monarch and Rocket Money-style apps. | Needs merchant clustering and cadence detection. The "top places" and monthly views already reveal recurring spend. | Top names by count. |
| AI or LLM categorization | "Smart" categorization. | Requires an API key and a server call, sends private spending data to a third party, and adds cost. The keyword seed plus name rules already cover a narrow domain. | Keyword dictionary. |
| Receipt attachments / photos, notes, comments | Tricount has attachments. | Read-only lens, no value for categorization. | None. |
| Budget-style "envelopes", goals, net worth, accounts | The Monarch/YNAB product shape. | Wrong product. | None. |
| Per-expense splitting across several categories (split transactions) | YNAB and Monarch have them. | The edge case ("supermarket receipt with groceries and household") is real, but the rule-by-name model gets far more complex when one expense maps to many categories. | Accept the inaccuracy. A single exception covers it. |
| Pie chart as the only visualization | The default in Tricount and Splitwise. | Unreadable beyond about 6 slices. Cannot be compared across periods. | Ranked bars, plus the stacked monthly chart. |
| Auto-applying suggestions silently | "Save me the clicking." | Wrong guesses become invisible and silently distort the charts. | Mark suggestions visibly, bulk-confirm. |
| CSV/Excel export of Insights | Common request. | The whole point of this app was to avoid the manual export dance. | Defer. |

## Behaviour Specifications (the decisions requirements need)

### Category lifecycle: rename, delete, assignments

Research note: Monarch and YNAB docs do not describe, in anything I could retrieve, what happens to transactions when a category is deleted. Quicken offers an optional recategorize step, and Mint moved transactions to the parent category (secondary sources, LOW confidence). Monarch makes default categories non-deletable (disable only). So there is no established standard to follow, which means the app should choose the safest behaviour:

| Action | Recommended behaviour | Why |
|--------|----------------------|-----|
| **Rename** | Change the label only. Assignments are stored by stable ID, so nothing else changes. | Free with ID-based design. Storing the category *name* in assignments is the common bug that breaks all of them. |
| **Delete custom category** | Confirmation dialog showing "N nombres y M gastos usan esta categoría". Offer a "Mover a..." selector defaulting to **Sin categoría**. After deleting, the affected name rules and exceptions are either migrated or removed, and the expenses return to the suggestion / uncategorized state. | Reversibility and visibility. Silent mass-reassign to "Otros" corrupts data the user cares about. Orphaned IDs referencing a missing category (an undefined lookup that crashes charts) is the failure to design against. |
| **Delete predefined category** | Not allowed. Allow *hide* (or simply not delete) instead. | Monarch does the same (disable, not delete). The keyword suggestions point to these IDs, so deleting one breaks the suggestion map. |
| **Rename predefined category** | Allowed if cheap (it is, with IDs). | Spanish phrasing preferences. |
| **Merge two categories** | Equals "delete A, move to B". Same dialog. | No separate feature needed. |
| **Orphan safety net** | Anywhere a category ID is resolved and not found, treat it as "Sin categoría". | Defends against corrupted or stale storage. |
| **Duplicate names** | Block custom category names that collide (case/accents-insensitive) with an existing one. | Two "Ocio" categories in a chart are confusing. |

### Rule change semantics

- Changing the category of a **name** applies to all existing and future expenses with that name. Existing per-expense exceptions are **kept**, since they are deliberate. Surface the count ("hay 2 excepciones que no cambian").
- Offer a one-click "aplicar a todos (borrar excepciones)" only if exceptions turn out to be confusing. Not v1.
- Changing one expense's category in the flat list should ask **once** which it means: "solo este gasto" vs. "todos los '<nombre>'". This is the Copilot and Monarch pattern ("create rule from this edit"), and the user's chosen model needs it. Default to "todos". Two clearly labelled buttons are enough.
- Everything is derived at read time, so there is no "apply to existing" step and no rule that "didn't apply".

### Refunds, income, reimbursements (Tricount entry types)

Per the reverse-engineered `API.md` (MEDIUM confidence, unofficial): `type_transaction` is `NORMAL` (expense, negative amount), `INCOME` (positive; the doc's income example is described "Refund"), or `BALANCE` (reimbursement, "transfer between members"). There is no distinct "refund" type.

| Entry type | Recommended handling | Rationale |
|------------|---------------------|-----------|
| `NORMAL` | Spending. Normalize sign to positive internally. | The base case. |
| `BALANCE` (reimbursement) | Show in list with a badge. **Always exclude from every total.** Not categorizable. | A settlement between two people is not spending, and counting it double-counts. Not a user option. |
| `INCOME` (incl. refunds) | Show in list with a badge. **Exclude from spending totals by default**, and show a visible note ("N ingresos excluidos, X €"). Do not offer categorization in v1. | The simplest honest rule. In a two-person tricount these should be rare. Netting refunds against the category they came from (Monarch and Copilot do this) needs a link between the refund and the original expense that this data does not have. |
| Deleted / inactive entries | Skip anything not `ACTIVE`. | The doc lists status as `ACTIVE` only. LOW confidence, so verify against real data. |

**Open question for requirements:** whether `INCOME` should *reduce* spending (net refunds in the month they arrive, in "Sin categoría" or a chosen category) rather than be excluded. Recommend exclusion plus the visible count for v1. If the user's real data has several large refunds, revisit. Check the data first. The first research task of the insights phase is to count `INCOME` and `BALANCE` entries in the actual ~900 expenses.

### Outliers (the one-off 2,450 € expense)

A single big expense does three kinds of damage: it flattens the monthly stacked bars, it inflates the monthly average of its category, and it dominates "top names". Reference apps handle this in four ways (exclude from reports, hide categories from charts, show medians, allow drill-down). Recommended, in priority order:

1. **Legend toggle** on the monthly chart (click a category to hide it). LOW complexity and handles "Viajes y alojamiento" spikes without any data model change. Table stakes.
2. **Per-expense "Excluir de los gráficos"** flag. LOW. Excluded from all totals, averages and rankings but still listed. The honest fix for a one-off. The excluded amount is always displayed ("1 gasto excluido: 2.450 €").
3. **Show mean and median** for the monthly figures. LOW.
4. **Biggest-expenses list** stays *unfiltered by exclusion* by default (it is the place the outlier is supposed to show up), with a subtle "excluido" badge where relevant.
5. **Do not auto-detect outliers.** Threshold-based detection (e.g. "> 3x median") is a trap on 900 rows. It will flag rent every month. Keep it manual.

Related category-level option: a category could be flagged "no incluir en promedios" (e.g. Viajes). Defer until the per-expense flag proves insufficient.

## Feature Dependencies

```
Fetch + normalize expenses (proxy)            [upstream, not a feature here]
    └──requires──> Expense list (search, filters, sort)
                       ├──requires──> Normalized-name key
                       │                  └──requires──> Name rules (name -> categoryId)
                       │                                     ├──requires──> Category model with stable IDs
                       │                                     │                  └──requires──> Category CRUD (rename/delete + orphan handling)
                       │                                     └──enhances──> Per-expense exceptions
                       ├──enhances──> Keyword suggestions ──requires──> Name rules + seed dictionary
                       │                  └──requires──> Bulk confirm (grouped by name)
                       └──requires──> Shared filter state (period, category, payer)
                                          └──requires──> Insights aggregation (derived categories, excludes BALANCE/INCOME)
                                                             ├──enables──> By-category ranked bars
                                                             ├──enables──> Monthly stacked trend
                                                             ├──enables──> By-payer view
                                                             ├──enables──> Averages / median
                                                             ├──enables──> Top names, biggest expenses
                                                             └──enables──> Drill-down (chart click -> filtered list)

Exclude-from-insights flag ──enhances──> Insights aggregation (needs the same per-expense storage as exceptions)
Group-by-name tagging view ──requires──> Name rules; ──enhances──> Bulk confirm
Coverage indicator ──requires──> Derived category state (confirmed / suggested / none)
Tricount-native category (optional) ──enhances──> Keyword suggestions
```

### Dependency Notes

- **Category model with stable IDs must come first.** Name rules, exceptions, suggestions and insights all reference category IDs. Retrofitting IDs onto a label-keyed store is a migration, so do it in the first storage design.
- **The derivation function is the keystone.** One pure function `resolveCategory(expense, state) -> { categoryId, source: exception | rule | suggestion | none }` feeds the list, tagging view, coverage indicator and every chart. Build and unit-test it before UI, since every later feature depends on it.
- **Shared filter state before Insights.** The list and Insights use the same period/category/payer filters. Doing it once makes drill-down nearly free.
- **Bulk confirm requires keyword suggestions.** The group-by-name view is useful without them, so ship the tagging view first and suggestions second.
- **Insights depends on tagging only for *quality*, not for function.** With suggestions, insights are useful before full tagging, which is why suggestions count in totals and the coverage indicator exists.
- **Exclusions and exceptions share storage.** Both are per-expense-ID maps, so build them together.
- **Conflict: "suggestions count in insights" vs. "confirmed-only" accuracy.** Resolved with the visible coverage indicator. No toggle needed in v1.

## MVP Definition

### Launch With (v1)

- [ ] Enter link/token, fetch via proxy, normalized list, manual refresh with last-updated and error states. The core value.
- [ ] Category model with stable IDs, 10 predefined, custom create/rename/delete (with count-confirm and move-to-"Sin categoría").
- [ ] Name rules (normalized key) plus per-expense exceptions, the precedence rule, and the "solo este / todos" prompt.
- [ ] Keyword suggestions, unconfirmed state visibly marked, bulk confirm grouped by name, sorted by total.
- [ ] List: search, filters (category incl. Sin categoría, payer, period), untagged-first, group-by-name tagging view, sort by date/amount, type badges for INCOME/BALANCE.
- [ ] Insights: by-category ranked bars, monthly stacked bars with legend toggle, by-payer, period presets, category filter, monthly average, top names, biggest expenses, drill-down to list.
- [ ] BALANCE excluded from all totals, INCOME excluded with a visible count.
- [ ] Per-expense "excluir de los gráficos" with a visible excluded count (the one-off answer).
- [ ] localStorage persistence keyed by token, with a schema version.

### Add After Validation (v1.x)

- [ ] Median next to mean, coverage indicator, month-over-month delta. Trigger: charts get used and the user asks "is this normal?".
- [ ] Category-level "no incluir en promedios". Trigger: exclusion by expense proves tedious.
- [ ] Tricount-native category as a low-priority suggestion source. Trigger: confirmed present and non-trivial in real data.
- [ ] Net INCOME refunds against spending. Trigger: real data shows material refunds.
- [ ] Tags export/import (clipboard/JSON), for backup and for the partner's device. Trigger: partner asks for the same tags, or storage is lost once. Note this is not a sync service. A tiny backup is the only mitigation for the browser-only decision.

### Future Consideration (v2+)

- [ ] Year-over-year comparison.
- [ ] Share-based ("my share") view as an alternative to "who paid". The data is available (`allocations`).
- [ ] Multi-tricount.
- [ ] CSV export of insights.

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Stable-ID category model + derivation function | HIGH | MEDIUM | P1 |
| Name rules + exceptions + precedence | HIGH | MEDIUM | P1 |
| Group-by-name tagging view | HIGH | MEDIUM | P1 |
| Keyword suggestions + bulk confirm | HIGH | MEDIUM | P1 |
| Custom category CRUD with safe delete | HIGH | MEDIUM | P1 |
| List search/filter/untagged-first | HIGH | LOW | P1 |
| By-category + monthly + by-payer charts | HIGH | MEDIUM | P1 |
| Period/category filter shared across views | HIGH | LOW | P1 |
| Exclude BALANCE / INCOME handling | HIGH (correctness) | LOW | P1 |
| Legend toggle + per-expense exclusion (outliers) | HIGH | LOW | P1 |
| Averages, top names, biggest expenses | MEDIUM-HIGH | LOW | P1 |
| Drill-down chart to list | MEDIUM | MEDIUM | P1 (cheap if filters shared) |
| Median, coverage indicator | MEDIUM | LOW | P2 |
| Month-over-month deltas | MEDIUM | LOW-MEDIUM | P2 |
| Tricount-native category as suggestion | LOW-MEDIUM | LOW | P2 (verify first) |
| Tags export/import backup | MEDIUM | LOW | P2 |
| Netting refunds | LOW-MEDIUM | MEDIUM | P3 |
| Share-based view | LOW (user chose "who paid") | MEDIUM | P3 |

## Competitor / Reference Feature Analysis

| Feature | Tricount | Splitwise Pro | Monarch / Copilot | Our Approach |
|---------|----------|---------------|-------------------|--------------|
| Category per expense | Fixed list plus custom (emoji) | Fixed list | Auto from bank, plus rules | Name rule + exception + keyword suggestion |
| Apply to all matching, including future | No | No | Rules apply to past and future | Yes, derived at read time |
| Bulk review | No | No | Yes (review queue, multi-select) | Group-by-name bulk confirm |
| Delete category semantics | Not documented | Not documented | Default categories non-deletable | Confirm with counts, move to Sin categoría |
| Insights by category | Pie chart | Pie chart (paid) | Rich reports | Ranked bars plus drill-down |
| Time dimension | Not mentioned in help | Unconfirmed | Yes | Monthly stacked bars plus period presets |
| By person | Not mentioned in help | "Group vs. me" ambiguity | Household members | By payer, explicitly labelled |
| Outlier handling | None | None | Exclude transaction/category | Exclude flag, legend toggle, median |
| Refunds/reimbursement | Entry types exist | n/a | Net or exclude | Exclude, with visible count |

## Sources

- Tricount Insights help (verified via fetch): https://help.tricount.com/articles/tricount-spending-insights. A pie chart by category. No filters, per-person or time mentioned.
- Tricount category blog posts: https://blog.tricount.com/en/add-categories-to-your-expenses and https://blog.tricount.com/en/better-understand-your-spendings. Custom categories, a category filter, a pie chart, and personal stats. These describe older app versions (4.5, 4.6).
- Tricount totals help (search snippet only): https://tricount.com/en/what-are-totals-tricount. "My total" vs. "Expenses total".
- `tricount-api` `API.md` (fetched): https://github.com/elrandar/tricount-api/blob/main/API.md. `type_transaction` NORMAL/INCOME/BALANCE, sign convention, `category` / `category_custom`, `allocations`, `amount_local` + `exchange_rate`. Reverse-engineered, so MEDIUM confidence.
- Splitwise App Store listing (search snippet): https://apps.apple.com/app/splitwise-bill-splitter/id458023433. Pro charts, "spending by category", and user reviews about drill-down and ambiguity. Whether monthly totals exist is unconfirmed.
- Monarch transaction rules: https://help.monarch.com/hc/en-us/articles/360048393372 ("Update existing transactions" checkbox) and default categories: https://help.monarch.com/hc/en-us/articles/360048883851 (disable, not delete).
- Copilot bank category rules: https://help.copilot.money/en/articles/13978302-bank-category-rules (rules apply to past and future transactions, not undoable), bulk editing: https://help.copilot.money/en/articles/7668990-bulk-editing-transactions, excluded transactions: https://help.copilot.money/en/articles/9718801-excluded-transactions (title seen in search results only, content not fetched).
- Category deletion behaviour in YNAB/Monarch: not found in official docs (see the lifecycle section). Quicken and Mint snippets are secondary, LOW confidence.
- User's own artifact "Pagos y gastos" feature list: from `/Users/franco.colman/Workspace/expenses-bridge/.planning/PROJECT.md` (Context section).

## Confidence Notes and Gaps

| Area | Confidence | Gap |
|------|------------|-----|
| Table-stakes list | MEDIUM-HIGH | Derived from consistent patterns across Monarch, Copilot and Tricount, plus the user's own artifact. |
| Tricount native Insights scope | MEDIUM | The help page is minimal. Older blog posts mention category filtering and personal stats. Current app behaviour was not tested. |
| Splitwise Pro chart detail | LOW | Only App Store text and user reviews. No official doc found. |
| Category deletion standards | LOW | No official doc for YNAB or Monarch found. The recommendation is a design choice, not a convention. |
| Entry-type semantics (INCOME, BALANCE) | MEDIUM | From unofficial `API.md`. Must be verified against the real ~900 entries (count of each type, sign, presence of `category` data, deleted entries, foreign currency). |
| Real name distribution (how many distinct names, how repetitive) | UNKNOWN | The "100-200 distinct names" figure is an estimate. Check against real data to size the tagging UX. |

