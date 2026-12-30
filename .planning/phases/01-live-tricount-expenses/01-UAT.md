---
status: testing
phase: 01-live-tricount-expenses
source: [01-VERIFICATION.md]
started: 2026-12-30T11:24:27Z
updated: 2026-12-30T11:24:27Z
---

## Current Test

number: 1
name: Redeploy production from current main, then open the app on a phone and paste the sharing link
expected: |
  Header shows 'Total gastado ...', 'N movimientos' and, when present, 'N ingresos excluidos'; month headers and the Fecha/Importe sort toggle are present. The Vercel build succeeds on Node 26.x.
awaiting: user response

## Tests

### 1. Redeploy production from current main, then open the app on a phone and paste the sharing link
expected: Header shows 'Total gastado ...', 'N movimientos' and, when present, 'N ingresos excluidos'; month headers and the Fecha/Importe sort toggle are present. The Vercel build succeeds on Node 26.x.
result: [pending]

### 2. Compare 'Total gastado' with the Tricount app's total for the same tricount
expected: Equal to the cent
result: [pending]

### 3. Compare the movement count in the header with the entry count the Tricount app shows
expected: Equal (none hidden, none dropped)
result: [pending]

### 4. On a phone, check month headers, the Fecha/Importe toggles, and that rows read without horizontal scrolling
expected: Month name without 'de' (e.g. 'diciembre 2026 · 1.234,50 €'), es-ES grouping with a euro sign, no horizontal scroll
result: [pending]

### 5. Set TRICOUNT_USER_AGENT to a bogus value in Vercel, redeploy, reload the app, then remove it and redeploy
expected: Spanish message naming TRICOUNT_USER_AGENT with the last loaded expenses still on screen; after reverting, data loads again with no code change
result: [pending]

### 6. Open DevTools on the deployed app (Network, Application > Local Storage, Sources) while loading
expected: No app UUID, device token or session token in any response, localStorage key (eb:app, eb:snap:*) or script
result: [pending]

### 7. Reload, press Actualizar twice, press Cambiar, paste again
expected: Reload shows the remembered tricount at once; the second Actualizar is blocked for 30 s; Cambiar returns to the paste box
result: [pending]

## Summary

total: 7
passed: 0
issues: 0
pending: 7
skipped: 0
blocked: 0

## Gaps
