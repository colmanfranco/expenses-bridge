---
phase: 02-categorize-expenses
reviewed: 2026-12-30T00:00:00Z
depth: standard
files_reviewed: 32
files_reviewed_list:
  - server/project.ts
  - shared/clock.ts
  - shared/snapshot.ts
  - src/App.tsx
  - src/domain/categories.ts
  - src/domain/categorize.ts
  - src/domain/filter.ts
  - src/domain/list.ts
  - src/domain/names.ts
  - src/domain/normalize.ts
  - src/domain/suggest.ts
  - src/domain/tags.ts
  - src/domain/tagsFile.ts
  - src/features/categories/CategoriesScreen.tsx
  - src/features/categories/CategoryForm.tsx
  - src/features/expenses/CategoryPill.tsx
  - src/features/expenses/CategorySheet.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/ExpenseRow.tsx
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/Header.tsx
  - src/features/expenses/NameGroupList.tsx
  - src/features/expenses/ReviewSheet.tsx
  - src/features/expenses/SuggestionStrip.tsx
  - src/features/tags/ExportImport.tsx
  - src/i18n/es.ts
  - src/index.css
  - src/state/tagsStore.ts
  - src/test-setup.ts
  - src/ui/SegmentedControl.tsx
  - src/ui/Sheet.tsx
  - src/ui/icons.tsx
findings:
  critical: 0
  warning: 6
  info: 5
  total: 11
  necessity: 1
status: issues_found
---

# Phase 2: Code Review Report

**Reviewed:** 2026-12-30
**Depth:** standard
**Files Reviewed:** 32
**Status:** issues_found

## Summary

Phase 2 is in good shape on the points the brief singled out. The resolution order
(Tricount > exception > rule > suggestion > none) is implemented correctly and consistently in
`resolveCategory` / `resolveNameLevel`. Untrusted keys are handled with `Object.hasOwn`, spread-built maps and
Map/Set. I found no `dangerouslySetInnerHTML`, and every label and name reaches the DOM as a text node or an
`aria-label` attribute. Colors go through a literal `bg-(--cat)` class plus `data-cat`, so no class name is built
from data. The import path checks size, JSON, schema and dangling ids before anything is written, and it asks
for a confirmation. No critical defects.

React rule: there is exactly one `useEffect` in phase-2 scope (`Header.tsx`), a pre-existing timer cleanup that
syncs with a browser timer, so it passes the decision tree (see IN-01 for the missing justification comment).
`useNow` is also a legitimate timer effect. Two ref-callback cleanups are used as effect substitutes:
`Sheet.tsx` (`showModal` / `close`) is judged legitimate because it syncs the DOM `<dialog>`, which is an
external system. `ExportImport.tsx` (`attach`) is not (WR-05).

The real problems are a Sheet backdrop-click bug that can discard user input, a stale category filter after a
delete, and writer/validator differentials around the tags file.

## Warnings

### WR-01: Tapping the Sheet's own padding is treated as a backdrop tap and closes the sheet

**File:** `src/ui/Sheet.tsx:48-50` (padding at lines 9-11)
**Issue:** `handleClick` closes the dialog when `event.target === event.currentTarget`. Every variant sets
`p-4` on the `<dialog>` element itself, and the footer wrapper adds more padding. A click in the 16 px gutter
around the content has the `<dialog>` as its target, because the gutter is part of the dialog's box. Such a
click closes the sheet, although the user did not tap the backdrop. On a phone, edge taps and imprecise touches
are common. The cost is real. The creation form in `CategorySheet` and `CategoriesScreen` (typed label and chosen
color), the review sheet (ticks and drafts), and the import confirmation all lose their state silently. A
text-selection drag that starts inside an input and ends in the gutter also produces a click on the dialog.
**Fix:** Compare the click position to the dialog's box instead of the target, which is the standard pattern:
```tsx
const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
  if (event.target !== event.currentTarget) return;
  const r = event.currentTarget.getBoundingClientRect();
  const inside =
    event.clientX >= r.left && event.clientX <= r.right &&
    event.clientY >= r.top && event.clientY <= r.bottom;
  if (!inside) event.currentTarget.close();
};
```
Alternatively, move the padding to an inner wrapper `<div className="p-4">` so a click that targets the
`<dialog>` can only be on the backdrop.

### WR-02: A category filter that points to a deleted custom category stays active while the select shows "Todas"

**File:** `src/features/expenses/ExpenseList.tsx:57,71` and `src/features/expenses/FilterBar.tsx:99-110`
**Issue:** `filters.categoryId` lives in `ExpenseList` state. The Categorías screen can be opened (and a custom
category deleted) while a filter on that category is active. After the delete, `filters.categoryId` still holds
the removed `cus:` id. `filterRows` matches nothing, so the list shows "Nada coincide con tu búsqueda". The
`<select>` has no option for that value, so the browser displays the first option, "Todas las categorías". The
button still says "Filtros (1)". The UI shows "all categories" while filtering to an empty set, and the
user cannot see why. The same shape applies to `payerName` if the member list changes on a refresh.
**Fix:** Normalize the filters against the live catalog before use, for example in `ExpenseList`:
```tsx
const effective = useMemo(
  () =>
    filters.categoryId !== null && !known.has(filters.categoryId)
      ? { ...filters, categoryId: null }
      : filters,
  [filters, known],
);
// use `effective` for filterRows / isFiltering / FilterBar
```

### WR-03: A rule or exception whose key is `__proto__` is written but silently dropped on the next load (writer/validator differential)

**File:** `src/domain/tags.ts:45,53,133-134` (writer) and `src/state/tagsStore.ts:114-118` (loader)
**Issue:** `assignName` / `setException` use computed-key spreads, so a key `__proto__` becomes an own property
and is persisted. `tagsDataSchema` (Zod 4 `z.record`) drops a `__proto__` key on parse. I reproduced this
with `serializeTags(assignName(EMPTY_TAGS, '__proto__', 'std:ocio'))` followed by `parseTagsFile`: it returns
`ok: true` with `nameRules: {}`. The same happens in `mergeStoredTags`, where the entry parses successfully, so
nothing is quarantined or backed up. The data is lost without any signal. A Tricount description of exactly
`__proto__` is unlikely, but the comments in `tags.ts` and `tagsStore.ts` claim that "what is written is always
what loads back". This case contradicts that claim, and it goes through the exported file as well, so an export
silently cannot carry such a rule.
**Fix:** Either make the writer refuse keys the validator drops (skip the write for `nameKey === '__proto__'` in
`assignName` / `confirmSuggestions` / `setException`), or store rules as an array of `[key, id]` pairs / `Map` so
no key is special. A differential test (`for each key in ['__proto__','constructor','toString'] write, serialize,
parse, expect equal`) would pin it.

### WR-04: The import validator accepts custom-category lists that the app's own form would refuse

**File:** `src/domain/tags.ts:121-132` and `src/domain/tagsFile.ts:72-79`
**Issue:** `tagsDataSchema` checks only the shape of each category. It does not check what `validateCategoryLabel`
and the id scheme guarantee for categories the app writes itself. I verified that a file with a whitespace-only
label (`" "`) and with the same category id twice parses `ok: true`. The same holds for a label whose `labelKey` is
empty (emoji only), and for labels equal to a predefined name or to "Sin categoría". The consequences are a
blank chip, duplicate React keys (`key={category.id}` in `CategorySheet`, `CategoriesScreen`, `FilterBar`),
`deleteCategory` removing both entries, and an ambiguous Tricount custom-text match (`byLabel` keeps the first).
The file is untrusted input, and a hand-edited or merged file (two devices' lists concatenated) is a plausible
way to get there.
**Fix:** After the schema parse in `parseTagsFile`, reject (reason `shape`) when ids are not unique or when
`validateCategoryLabel(label, others)` is non-null for any category (check each against the list without
itself). Keep the store schema as it is, so a healthy stored value still loads.

### WR-05: ExportImport stops its status timer through an obscure ref-callback cleanup that guards a state that cannot occur

**File:** `src/features/tags/ExportImport.tsx:68-74,118`
**Category:** necessity
**Issue:** `attach` is a ref callback attached to the Export button purely so that its cleanup runs on unmount
and clears `timer`. This is an effect in disguise. It does not tie the button to any DOM resource, and the intent
is easy to miss. The problem it prevents (the 4 s timeout calling `setStatus` after the component unmounted) is
not a problem in this stack: React 19.3.1 (`package.json`) ignores state updates on unmounted components and no
longer warns about them, and the timer holds nothing else. `Header.tsx` solves the same situation with a plain
`useEffect`, so the two components are inconsistent. If the cleanup were needed, the project rule says a timer
cleanup is a `useEffect` with a one-line justification. It is not needed here.
**Fix:** Delete `attach` and the `ref={attach}`, and keep `showStatus` (the clear-previous-timeout logic is still
right for back-to-back messages). If a timer cleanup is wanted for test hygiene, use a named `useEffect` that
returns the `clearTimeout` and carries the comment "browser timer".

### WR-06: `downloadText` revokes the object URL synchronously after `click()`

**File:** `src/features/tags/ExportImport.tsx:20-29`
**Issue:** `URL.revokeObjectURL(url)` runs in the same task as `link.click()`. Browsers start the download
asynchronously, and Safari and Firefox are known to fail or save an empty or missing file when the blob URL is
revoked before the download has begun. The export exists as the escape hatch for Safari evicting storage (see
the header comment), and the user's devices are phones, so it should work reliably on Safari/iOS. Tests inject
`download`, so the real path is not covered.
**Fix:**
```ts
link.click();
link.remove();
setTimeout(() => URL.revokeObjectURL(url), 10_000);
```

## Info

### IN-01: The one `useEffect` in scope has no justification comment

**File:** `src/features/expenses/Header.tsx:54-59`
**Issue:** The effect clears the cooldown timeout on unmount. It syncs with a browser timer, so it passes the
project rule, and it predates phase 2. The rule in `.claude/CLAUDE.md` also asks for a one-line comment above
every kept effect that names the external system, and none is there (the comment above `refresh()` covers the
timeout, not the effect). The same observation holds for the cleanup, as in WR-05: a late
`setCoolingDown(false)` on an unmounted component is harmless in React 19, so the effect could be dropped
without any visible change.
**Fix:** Add `// Browser timer: clear the pending cooldown on unmount.` above the effect, or remove the effect
together with the ref.

### IN-02: Import and export status line is a live region that is inserted together with its content

**File:** `src/features/tags/ExportImport.tsx:136-140`
**Issue:** `<p role="status">` is mounted only when `status !== null`. Many screen readers do not announce a live
region that appears already filled. `ExpenseList` keeps its announcement region always mounted, which is the
reliable pattern. The result ("Etiquetas importadas...") is therefore likely silent for assistive technology.
**Fix:** Render the `<p role="status" className={status === null ? 'sr-only' : ...}>` permanently and change only
its text.

### IN-03: "Este mes" / "Este año" use a date read once at mount

**File:** `src/features/expenses/ExpenseList.tsx:55`
**Issue:** `todayValue` is captured in `useState` and never refreshed, so a tab left open across a month
boundary filters by the old month until reload. The cost is small for a two-person app. The comment documents
the choice, but a refresh (`Actualizar`) does not update it either.
**Fix:** Optional: derive `todayValue` from the same clock as `useNow`, or accept and note it as known.

### IN-04: `aria-controls` points to an element that does not exist while the filter panel is closed

**File:** `src/features/expenses/FilterBar.tsx:83-84,91-92`
**Issue:** The button has `aria-controls={panelId}` at all times, but the panel with that id is mounted only when
`open` is true.
**Fix:** Set `aria-controls` only while open (`aria-controls={open ? panelId : undefined}`), or keep the panel
mounted with `hidden`.

### IN-05: The jsdom `close()` shim dispatches `close` even when the dialog is already closed

**File:** `src/test-setup.ts:7-10`
**Issue:** The real `HTMLDialogElement.close()` is a no-op for a dialog that is not open, and it fires the `close`
event asynchronously. The shim fires it synchronously every time. `Sheet.handleClose` and the StrictMode
re-attach comment in `Sheet.tsx` depend on exactly that ordering, so component tests cannot show the real
behavior (including the interaction with nested dialogs in `CategoriesScreen`, where React bubbles the inner
dialog's `close` through the fiber tree to the outer `onClose`; the `open` check in `handleClose` is what
protects it). There are also no tests for the padding click in WR-01.
**Fix:** Make the shim return early when `!this.open` and queue the event with `queueMicrotask`, and add a
Sheet test for a click on the dialog box versus the backdrop.

---

_Reviewed: 2026-12-30_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
