---
status: complete
phase: 03-spending-insights
source: [03-VERIFICATION.md]
started: 2026-12-31T22:01:45Z
updated: 2027-01-01T12:24:24.199Z
---

## Current Test

[testing complete]

## Tests

### 1. iPhone Safari at 375px with the real tricount — month taps, month sheet arrows, month and review sheets, tooltip, legend wrapping
expected: Ticks never overlap and the Y axis fits '10.000 €'; a tap opens the nearest month and the arrows fix a near miss in one tap; both sheets keep focus inside, close on Escape/backdrop/close button, return focus to the opener and sit at the bottom of the screen
result: pass

### 2. Overflow at 360px and 375px — Gastos and Resumen end to end, Total tile and two-column stat tiles
expected: Nothing outside a chart scrolls horizontally; long amounts wrap inside the tiles; long custom category labels and name rows truncate well; hover and pressed fills are visible
result: pass

### 3. Dark mode and control states — switch OS light/dark with the app open; Gastos, Resumen, every sheet, Categorías
expected: Scheme follows live with no reload; text and chart marks legible; hatch, payer chart, 0.45 fade, pills and dashed suggestion outlines visible; native pickers and selects follow the scheme; no white surface remains in dark
result: pass

### 4. Screen reader — 'Cambios sin aplicar' announcement, summary focus after drill-down, category share and bar labels
expected: Announcements and labels read naturally in Spanish; focus lands on the Gastos summary after a drill-down
result: pass

### 5. Resumen suggestion note at 360px in light and dark, confirming from the note
expected: Reads naturally, wraps without pushing the chevron, hover/pressed/focus states visible; confirming from the note feels the same as from Gastos
result: pass

## Summary

total: 5
passed: 5
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

## Deferred Follow-Ups

- test: 3
  idea: "pass, the only issue is that I would like a button to toggle to dark or light mode (button with an icon only)"
  deferred_at: 2027-01-01
