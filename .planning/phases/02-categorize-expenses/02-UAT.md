---
status: testing
phase: 02-categorize-expenses
source: [02-VERIFICATION.md]
started: 2026-12-30T16:39:28Z
updated: 2026-12-30T16:39:28Z
---

## Current Test

number: 1
name: iPhone Safari sheets and layout at 375/360/343px
expected: |
  Sheets trap focus, close on Escape/backdrop and return focus to the opener; no horizontal overflow; 60-char names and 40-char labels truncate or clamp without pushing the amount off screen; the on-screen keyboard keeps the new-category input and its buttons visible and scrollable.
awaiting: user response

## Tests

### 1. iPhone Safari sheets and layout at 375/360/343px
expected: Sheets (tagging, review, Categorías) trap focus, close on Escape/backdrop (not on their padding) and return focus to the opener; no horizontal overflow; 60-char names and 40-char labels truncate or clamp without pushing the amount off screen; the iOS keyboard keeps the new-category input and its buttons visible and scrollable.
result: [pending]

### 2. Two tabs tagging at once
expected: The tab that persists last owns the whole 'eb:tags' blob (last-write-wins, no merge); no UI error appears and nothing throws.
result: [pending]

### 3. Keyword table read-through
expected: src/domain/suggest.ts holds only shop/brand names and generic words, no private name or term; suggestions on the real tricount look sensible.
result: [pending]

### 4. Refresh against the live tricount
expected: Tags persist across Actualizar, including entries Tricount added later; any entry with a Tricount category shows the locked "desde Tricount" pill.
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
