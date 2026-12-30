---
status: complete
phase: 01-live-tricount-expenses
source: [01-VERIFICATION.md]
started: 2026-12-30T11:24:27Z
updated: 2026-12-30T12:52:17.726Z
---

## Current Test

[testing complete]

## Tests

### 1. Redeploy production from current main, then open the app on a phone and paste the sharing link
expected: Header shows 'Total gastado ...', 'N movimientos' and, when present, 'N ingresos excluidos'; month headers and the Fecha/Importe sort toggle are present. The Vercel build succeeds on Node 26.x.
result: pass

### 2. Compare 'Total gastado' with the Tricount app's total for the same tricount
expected: Equal to the cent
result: pass
note: "User accepted a 0.04 EUR gap vs the Tricount app as minimal. Cause: 31 entries entered in ARS; the app total derives from currency conversion with different rounding, while the proxy sums the converted EUR amounts Tricount stores per entry. EUR-entered rows and allocations reconcile exactly."

### 3. Compare the movement count in the header with the entry count the Tricount app shows
expected: Equal (none hidden, none dropped)
result: pass

### 4. On a phone, check month headers, the Fecha/Importe toggles, and that rows read without horizontal scrolling
expected: Month name without 'de' (e.g. 'diciembre 2026 · 1.234,50 €'), es-ES grouping with a euro sign, no horizontal scroll
result: pass

### 5. Set TRICOUNT_USER_AGENT to a bogus value in Vercel, redeploy, reload the app, then remove it and redeploy
expected: Spanish message naming TRICOUNT_USER_AGENT with the last loaded expenses still on screen; after reverting, data loads again with no code change
result: pass

### 6. Open DevTools on the deployed app (Network, Application > Local Storage, Sources) while loading
expected: No app UUID, device token or session token in any response, localStorage key (eb:app, eb:snap:*) or script
result: pass

### 7. Reload, press Actualizar twice, press Cambiar, paste again
expected: Reload shows the remembered tricount at once; the second Actualizar is blocked for 30 s; Cambiar returns to the paste box
result: pass

### 8. Every failure state offers a way back to the paste box (never a dead end or blank page)
expected: A remembered tricount that fails to load, blocked browser storage, or a failed Temporal polyfill download still shows a usable screen with a way back to the initial paste box
result: issue
reported: "WR-01 – no way back after a failed load -> we should add a way back to the main page. WR-02 / WR-03 – blank page -> same case here, the ability to go to the initial page always"
severity: major
source: 01-REVIEW.md WR-01, WR-02, WR-03
retest: pass
retested_at: 2026-12-30
retest_note: "User re-checked on the deployed app (a871e02, includes 01-08/01-09, quick tasks D-23/D-24 and review fixes WR-04..WR-12) and reported it ok."

## Summary

total: 8
passed: 7
issues: 1
pending: 0
skipped: 0
blocked: 0

## Gaps

- gap_id: G-01-8
  truth: "Every failure state offers a way back to the paste box; the app never shows a dead end or a blank page"
  status: resolved
  resolved_by: 01-09-PLAN.md
  resolved_at: 2026-12-30
  reason: "User reported: WR-01 – no way back after a failed load -> we should add a way back to the main page. WR-02 / WR-03 – blank page -> same case here, the ability to go to the initial page always"
  severity: major
  test: 8
  root_cause: "Diagnosed in 01-REVIEW.md: (WR-01) the error screen for a remembered token with no cached snapshot renders only Actualizar, and the persisted activeToken is never validated against TOKEN_PATTERN; (WR-02) readSnapshot touches localStorage unguarded during render, setActiveToken inside queryFn can throw and fail a good load, and there is no error boundary; (WR-03) the top-level await import of temporal-polyfill/global has no error handling"
  artifacts:
    - path: "src/App.tsx"
      issue: "error-without-data screen has no Cambiar action"
    - path: "src/state/appStore.ts"
      issue: "persisted activeToken not validated on rehydrate"
    - path: "src/data/useSnapshot.ts"
      issue: "readSnapshot during render unguarded; setActiveToken inside queryFn can reject a successful load"
    - path: "src/storage/snapshotCache.ts"
      issue: "getItem/removeItem not wrapped in try/catch"
    - path: "src/main.tsx"
      issue: "polyfill import failure leaves a blank page; no top-level error boundary"
  missing:
    - "Cambiar action on the remembered-token error screen, reusing the existing onChange logic"
    - "Validate persisted activeToken with isValidToken on rehydrate (merge/migrate), falling back to null"
    - "Guard localStorage reads (lazy access, try/catch, return null); move setActiveToken out of queryFn or guard it"
    - "Top-level React error boundary with a Spanish message and a button that clears the active token and returns to the paste box"
    - "try/catch around the polyfill import rendering a minimal Spanish error with reload"
    - "Tests for each failure path"
  debug_session: ""
