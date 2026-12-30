# Phase 1 Spike: live Tricount capture and deployed checks

Recorded on 2026-12-30 from `npm run capture` (dev installation, one live read) and `npm run smoke` against the production deployment. Aggregates only: counts, enum values, booleans, byte sizes, dates and latencies. No token, member name, description, uuid or money amount appears here. The candidate totals and the near-midnight entries stay in `.private/capture-summary.json` for the plan 01-07 reconciliation.

## Spike answers

Numbering follows the Spike Checklist in `01-RESEARCH.md`.

1. **Envelope, pagination, entry count.** Top-level keys are `Pagination` and `Response`; the single `Response` item has the key `Registry`. The registry holds 17 keys, among them `all_registry_entry`, `memberships`, `currency`, `category`, `public_identifier_token`. `Pagination` has `future_url`, `newer_url` and `older_url`, and all three are `null` in the captured response, so there is no further page. `all_registry_entry` has 958 rows; 958 is not a round number (`roundNumberFlag: false`). The earliest date (2024-09-22) is not later than 2024-09-30, so the history reaches back to the start of the tricount. The user did not report an entry count from the Tricount app, so no comparison against the app count exists; the truncation conclusion rests on the null pagination links, the non-round count and the early minimum date. Verdict: not truncated.
2. **Type, status, sign.** `type_transaction`: NORMAL 958, nothing else. `status`: ACTIVE 958, nothing else. Pairs: NORMAL/ACTIVE 958. Sign tally for NORMAL: 958 negative, 0 positive, 0 zero. No INCOME, BALANCE, INACTIVE or SETTLED rows exist in this tricount at capture time, so what SETTLED rows are, the sign of INCOME and BALANCE rows, and whether deleted entries appear as INACTIVE remain unobserved here (the normalizer keeps its defensive policy from research and the synthetic fixtures). The three candidate policies (ACTIVE, ACTIVE+SETTLED, NOT_INACTIVE) therefore all count 958 expenses.
3. **Currency.** EUR on all 958 entries, registry currency EUR. `amount_local` is present on 958 of 958 entries.
4. **Dates.** The date regex matches all 958 entries. Minimum 2024-09-22, maximum 2026-12-29. Two entries lie within an hour of midnight; their date and amount are in `.private/capture-summary.json` so the user can compare them with the Tricount app in plan 01-07 and decide whether upstream timestamps are UTC or local.
5. **Owner and identity shapes.** Owner shape: nested (`membership_owned`) on 958, flat on 0, missing on 0. `uuid` is present on 958 of 958 entries. Members with a real display name: 2 (a boolean-style check per member; the uuid fallback is not needed for them).
6. **Categories.** `category` values: UNCATEGORIZED 956, ENTERTAINMENT 2. `category_custom` is populated on 0 entries. Tricount's own categories are therefore almost unused, and the app's categorization starts from a blank slate.
7. **Payload size.** Raw registry JSON 1 852 976 bytes; projected snapshot 239 224 bytes; Vercel response cap 4 500 000 bytes. The projection is about 5.3 percent of the cap and matches the pre-spike estimate of roughly 250 KB for 900 entries. The deployed response measured by smoke is the same 239 224 bytes.
8. **Candidate totals.** Counts are 958 under all three status policies (see item 2). The money totals are kept out of this public file; they are in `.private/capture-summary.json` for the reconciliation against the Tricount app in plan 01-07.
9. **Token length and charset, link shape.** The real share token is 18 characters long, starts with `t`, and matches `TOKEN_PATTERN` (`^t[A-Za-z0-9]{6,64}$`), so `shared/token.ts`, `src/domain/token.ts` and `tests/domain/token.test.ts` stay unchanged. The shape of the user's sharing link was not reported separately; the parser accepts a bare token and `tricount.com` or `www.tricount.com` links with an optional language prefix, trailing slash, query and hash. The phone paste human check below is what proves the real link shape.
10. **Deployed function.** Vercel egress reaches the Tricount API: the production function returned 200 with 958 entries for the allowlisted token, using only the Secret environment variables created by the registration script. See Deployed checks for latencies.

## Implications for the normalizer

- **Kinds and statuses present:** only NORMAL with ACTIVE exist today. The policy constants for INCOME, BALANCE, SETTLED and INACTIVE rest on research and the synthetic fixtures, not on observed live rows; the normalizer must stay defensive for them (unknown status means counted or excluded by the documented constant, never a crash).
- **INACTIVE and SETTLED:** not observed. No deleted entries came through the registry read, and no SETTLED rows were seen, so the question of what SETTLED rows are stays open until such a row appears.
- **Sign:** NORMAL amounts are all negative (958 of 958). The normalizer takes the negated signed amount as the spend for NORMAL rows (money out is positive) and sums those signed values, with no absolute-value shortcut, so a positive NORMAL entry would lower spending exactly as the signed sum says.
- **Date format:** the date regex matched every entry (`dateFormatAllMatch: true`), so the date parser needs no fallback format. The UTC versus local question is open until the user compares the two near-midnight entries.
- **Owner shape:** nested only (`membership_owned`); the flat `membership_uuid_owner` shape was not seen. Keep supporting both, because the capture is one tricount at one moment.
- **Display names:** the 2 members counted have real display names, so the uuid fallback does not trigger for them.
- **Identity:** every entry has a `uuid`, so it can serve as the stable entry id.
- **Currency:** a single currency equal to the registry currency, with `amount_local` on every entry, so the single-currency assumption holds.
- **Categories:** Tricount categories are 99.8 percent UNCATEGORIZED, so they are not a useful source for the app's categories.
- **Size:** 239 224 bytes projected for 958 entries leaves a margin of about 18 times to the 4.5 MB cap, so no pagination or trimming of the snapshot is needed for this tricount.

## Deployed checks

Target: the default production URL `https://expenses-bridge.vercel.app` (D-16), function region `cdg1` (Paris, D-20), run on 2026-12-30.

| Case | Result | Latency |
|------|--------|---------|
| POST | 405 METHOD_NOT_ALLOWED, PASS | 324 ms |
| malformed token | 400 INVALID_TOKEN, PASS | 156 ms |
| extra parameter | 400 INVALID_TOKEN, PASS | 151 ms |
| non-allowlisted token | 403 TOKEN_NOT_ALLOWED, PASS | 98 ms |
| allowlisted token (1st) | 200, 958 entries, 239 224 bytes, PASS | 3 971 ms |
| allowlisted token (2nd) | 200, 958 entries, 239 224 bytes, PASS | 136 ms |

- **Lock-down matrix:** all six cases pass (`npm run smoke` exit 0).
- **First request:** 3 971 ms covers the upstream login with the device token plus the registry read from a fresh instance cache. It was the first request of this smoke run, so it is not a guaranteed cold start from a fresh deployment (an instance may already have been warm); the order of magnitude (about 4 s) is the figure to plan the loading state around.
- **Second request:** 136 ms, served by the 30 s per-token snapshot cache of the same instance (D-21).
- **Success criterion 5 (cold start with env credentials only):** the deployed function works with only the environment credentials, no code change and no local file. The explicit redeploy-then-first-request drill and the bogus-User-Agent drill remain with the user (human checks of plan 01-05).
- **User-Agent:** `TRICOUNT_USER_AGENT` is unset in Vercel, so the code default applies; the 200 responses show it is accepted today.
- **Build warnings:** the two `Unknown env config "cache-dir"` npm warnings in the Vercel build log come from Vercel's build image environment, not from this repository, and are harmless.

## Reconciliation decision

Recorded during plan 01-07 (decision D-18). Policy only: no amounts, totals, names or descriptions.

- **Option chosen by the user:** `option-active` (count ACTIVE only; header count = rows shown in the list). The reply was "option-active, midnight ok".
- **`HIDDEN_STATUSES`:** `INACTIVE` (deleted entries, left out of the list and counted as hidden).
- **`NOT_COUNTED_STATUSES`:** `SETTLED` (shown greyed with the 'No cuenta' badge, never counted).
- **`KNOWN_STATUSES`:** `ACTIVE`, `INACTIVE`, `SETTLED`. A status outside this list counts when the row is a NORMAL expense and is reported in a header warning.
- **`ENTRY_COUNT_MODE`:** `rows` (the header count is the number of rows shown in the list).
- **`POLICY_KEY`:** `ACTIVE` (the candidate in `.private/candidates.json` that `tests/domain/reconcile.real.test.ts` compares the normalizer with).
- **Near-midnight check:** the user confirmed "midnight ok": both near-midnight entries show the same calendar day in the Tricount app as in the first ten characters of the upstream date text. Upstream dates are therefore read as wall-clock text without a zone (`Temporal.PlainDateTime`), never as an instant, so no process or browser time zone can move an entry to another day or month.
- **Total matched the Tricount app to the cent:** not explicitly confirmed. The user selected the option and did not report a different total or entry count. What is verified: the normalizer total equals the independent candidate computation for `POLICY_KEY` on the real snapshot (`reconcile.real.test.ts`, run locally). The check against the app's own total stays as the Task 3 human check on the deployed app.
