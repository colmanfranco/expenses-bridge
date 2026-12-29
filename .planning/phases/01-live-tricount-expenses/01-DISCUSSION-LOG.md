# Phase 1: Live Tricount Expenses - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-29
**Phase:** 01-live-tricount-expenses
**Areas discussed:** First visit + memory, Loading + errors, Expense list look, Setup + deploy

---

## First visit + memory

### Empty first-visit screen

| Option | Selected |
|--------|----------|
| Single paste box | ✓ |
| Paste box + help |  |
| You decide |  |

**User's choice:** Single paste box: app name, one line, field 'Pega el enlace de tu Tricount', 'Cargar' button

### Header after load

| Option | Selected |
|--------|----------|
| Title + members |  |
| Title only |  |
| You decide |  |

**User's choice:** Tricount title + both members' names + total spent + entry count

### Switch/forget tricount

| Option | Selected |
|--------|----------|
| Small 'Cambiar' link | ✓ |
| Settings menu |  |
| No switching |  |

**User's choice:** Small 'Cambiar' link in header returns to paste box; tags for that token are kept

### Non-allowlisted / malformed link message

| Option | Selected |
|--------|----------|
| Generic |  |
| Explicit | ✓ |
| You decide |  |

**User's choice:** Explicit: says the tricount is not authorized and to add it to TRICOUNT_ALLOWED_TOKENS and redeploy

---

## Loading + errors

### Open with remembered tricount

| Option | Selected |
|--------|----------|
| Cached, then refresh |  |
| Always fetch first |  |
| Cached only |  |

**User's choice:** Show cached expenses instantly, fetch fresh in background, update quietly

### Refresh + last updated placement

| Option | Selected |
|--------|----------|
| In the header |  |
| Pull to refresh |  |
| You decide |  |

**User's choice:** Header: small Actualizar button next to Actualizado hace X

### Error display with cached data

| Option | Selected |
|--------|----------|
| Banner above list |  |
| Toast |  |
| You decide |  |

**User's choice:** Yellow banner above list with reason and age of shown data; list stays usable

### Error message tone

| Option | Selected |
|--------|----------|
| Plain + fix hint | ✓ |
| Plain only | ✓ |
| You decide |  |

**User's choice:** Plain Spanish + concrete fix hint (e.g. update TRICOUNT_USER_AGENT in Vercel and redeploy)

---

## Expense list look

### Primary device

| Option | Selected |
|--------|----------|
| Phone first | ✓ |
| Desktop first |  |
| Both equally |  |

**User's choice:** Phone first; compact rows that scale up on laptop

### Arranging ~900 expenses

| Option | Selected |
|--------|----------|
| Month headers | ✓ |
| Flat list |  |
| Paged |  |

**User's choice:** Month headers with month total, newest first, all loaded; amount sort drops headers

### Income/settle-up rows

| Option | Selected |
|--------|----------|
| Shown, greyed + badge | ✓ |
| Hidden by default |  |
| You decide |  |

**User's choice:** Shown, greyed, with Ingreso/Liquidación badge

### Row content

| Option | Selected |
|--------|----------|
| Name, amount, date, payer | ✓ |
| Plus the split |  |
| You decide |  |

**User's choice:** Name bold + amount right; date and pagó X small below; room for Phase 2 category pill

---

## Setup + deploy

### Who runs registration script

| Option | Selected |
|--------|----------|
| You run it, I guide |  |
| Claude runs it |  |

**User's choice:** User runs it locally (! npm run register); writes git-ignored file; user adds values to Vercel; secrets never in chat

### Deploy method

| Option | Selected |
|--------|----------|
| GitHub integration | ✓ |
| Vercel CLI | ✓ |
| You decide |  |

**User's choice:** Vercel GitHub integration: push to main deploys, PRs get previews

### URL

| Option | Selected |
|--------|----------|
| Default vercel.app | ✓ |
| Custom domain |  |

**User's choice:** Default *.vercel.app

### Local dev data

| Option | Selected |
|--------|----------|
| Saved copy by default |  |
| Always live |  |
| Fake data |  |

**User's choice:** Git-ignored saved copy of real tricount by default; env switch for live

---

## Claude's Discretion

- Visual style, exact copy beyond fixed strings, loading skeleton style.

## Deferred Ideas

None.
