# Phase 02.1 — Tricount API coverage

Capability surface of the unofficial Tricount API (upstream `API.md`) against this phase. D-15 and the project constraints limit the proxy to reading one allowlisted tricount and changing the category of its existing expenses; everything else is a reasoned opt-out.

| capability | decision | reason |
|---|---|---|
| installation registration (POST session-registry-installation, one-time) | INTEGRATE | Existing local script scripts/register.ts (Phase 1); never called by the proxy |
| device-token login (POST session-registry-installation with device token) | INTEGRATE | Proxy session login, unchanged from Phase 1; reused by the write route |
| registry read (GET registry by share token) | INTEGRATE | Proxy read path, plus the server-side entry index the write route uses |
| entry category edit (PUT registry-entry, category and category_custom only) | INTEGRATE | The phase's write path (D-15, SYNC-07); plans 02.1-01, 02.1-03 |
| registry-synchronization (join a tricount) | OPT-OUT | One-way: spike on a throwaway tricount only (02.1-01/02); production join only on the go-bulk-join ruling at the 02.1-02 checkpoint, carried out once by the user-run script of 02.1-17 (retired on every other ruling), never by the proxy |
| create tricount | OPT-OUT | D-15: the app never creates tricounts; reading and categorizing an existing one is the whole scope |
| update tricount settings or title | OPT-OUT | D-15: only expense categories are written; tricount settings stay as the Tricount app sets them |
| delete tricount | OPT-OUT | D-15: destructive and out of scope; the proxy forwards no arbitrary method or path |
| membership list and rename | OPT-OUT | Members already arrive in the registry read; renaming people is out of scope (D-15) |
| create expense entry | OPT-OUT | PROJECT Out of Scope: adding expenses stays in the Tricount app |
| delete expense entry | OPT-OUT | PROJECT Out of Scope: deleting expenses stays in the Tricount app; destructive |
| edit non-category entry fields (amount, date, payer, allocations, description) | OPT-OUT | D-15: the write schema is strict and accepts only category and category_custom; any other field is a 400 |
| user profile read | OPT-OUT | Not needed: the proxy gets the user id from the login response |
| gallery attachments (GET, POST, DELETE) | OPT-OUT | Receipts and photos are not part of categorizing spending |
| attachment upload | OPT-OUT | Receipts and photos are not part of categorizing spending; would widen the write surface |
| exchange rates | OPT-OUT | Amounts are shown in the tricount currency from the registry; no conversion feature is planned |
