---
phase: 03-spending-insights
plan: 03
subsystem: ui
tags: [tailwind, dark-mode, theme-tokens, prefers-color-scheme, vitest]

requires:
  - phase: 03-spending-insights
    provides: "03-01: [data-cat] --cat-chart variable and the light surface/accent/on-accent/danger tokens in @theme static"
provides:
  - "System-following dark theme: unlayered prefers-color-scheme block re-theming surface, accent, on-accent, danger and the gray, red, amber and blue steps"
  - "Dark --cat-chart shade for each of the 20 palette ids, pinned by a node test"
  - "color-scheme light dark in :root and index.html, and a body rule that paints the canvas in the surface color"
  - "SegmentedControl, Sheet, App, Header, PasteBox, ErrorScreen, ProgressSheet, CategoryForm and CategoriesScreen on the tokens, the Control States recipes and the four-size type scale"
affects: [03-04, 03-05, 03-06, 03-11]

actuals:
  tokens: 36000
  basis: touched
  tasks: 3
  commits: 3
plan_head_before: ca777462ade75f6ed08d20c78caa83e317473882
plan_head_after: 687b98571702cb28f334bb2e7ad70521fb101aa2
commits: 3

tech-stack:
  added: []
  patterns:
    - "Dark mode is CSS variables only: recipes use gray-* steps that the dark media block remaps, so no dark: prefix appears on a recipe"
    - "A node test reads src/index.css as text and pins tokens by block, because jsdom does not evaluate media queries"

key-files:
  created:
    - tests/ui/theme.test.ts
  modified:
    - src/index.css
    - index.html
    - src/ui/SegmentedControl.tsx
    - src/ui/Sheet.tsx
    - src/ui/Sheet.dom.test.tsx
    - src/App.tsx
    - src/features/expenses/Header.tsx
    - src/features/expenses/FilterBar.dom.test.tsx
    - src/features/setup/PasteBox.tsx
    - src/features/setup/ErrorScreen.tsx
    - src/features/writes/ProgressSheet.tsx
    - src/features/categories/CategoryForm.tsx
    - src/features/categories/CategoriesScreen.tsx

key-decisions:
  - "Accent (selection, primary buttons, progress fill, focus outlines) is the accent token, not a literal black, so it flips to #f3f4f6 on #111827 in dark"
  - "Dark chart shades are declared inside the dark media block after the light [data-cat] rule and win by source order; the light --cat-chart stays var(--cat)"
  - "Text inputs (PasteBox link field, CategoryForm name field) keep their plain border: the Input-border hover recipe names date boxes and selects only, and the plan scoped the migration to the listed controls"

patterns-established:
  - "Primary button: cursor-pointer bg-accent text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 (enabled: guards when the button can be disabled) plus the accent focus outline"
  - "Secondary and text-style buttons on a surface: cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200"

requirements-completed: [INS-10]

coverage:
  - id: D1
    description: "The app follows the system color scheme with no toggle: under prefers-color-scheme dark the surface, accent, on-accent, danger and the gray, red, amber and blue steps switch through theme variables"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "tests/ui/theme.test.ts (light tokens, dark tokens, gray/red/amber/blue steps)"
        status: pass
      - kind: other
        ref: "npm run build: dist CSS contains the prefers-color-scheme dark block and --color-on-accent"
        status: pass
    human_judgment: false
  - id: D2
    description: "Native controls and the page canvas follow the scheme: color-scheme light dark in :root and index.html, body painted in the surface color"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "tests/ui/theme.test.ts#follows the system scheme for native controls and the page canvas"
        status: pass
    human_judgment: true
    rationale: "The test pins the declarations; whether the native date picker, select and dialog actually render dark, and the canvas matches the surface, needs a real browser in dark mode (UI-SPEC dark-mode backstop, 03-11)."
  - id: D3
    description: "Each of the 20 palette ids has its dark --cat-chart shade from the UI-SPEC table and a light --cat-chart equal to --cat"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "tests/ui/theme.test.ts (one case per PALETTE_IDS id, plus a no-extra-ids case)"
        status: pass
    human_judgment: false
  - id: D4
    description: "SegmentedControl, Sheet, App, Header, PasteBox, ErrorScreen, ProgressSheet, CategoryForm and CategoriesScreen use bg-surface, bg-accent text-on-accent, outline-accent and bg-danger, with no literal white or black, font-medium, font-bold or text-xs left"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "npx vitest run (52 files, 1103 tests) plus the task acceptance greps for the literal classes (0 hits)"
        status: pass
    human_judgment: true
    rationale: "The class swap is checked by grep and the existing suite; legibility of text and marks, no stray white surface and the sheet backdrop in both schemes is a visual pass (03-11)."
  - id: D5
    description: "Every control in the migrated screens has hover, pressed and focus states from the Control States recipes"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "acceptance greps: hover: present in PasteBox, ErrorScreen, ProgressSheet, CategoryForm and CategoriesScreen; Sheet.dom.test and FilterBar.dom.test class assertions pass"
        status: pass
    human_judgment: true
    rationale: "Whether the hover and pressed fills are visible and legible in dark needs a visual check (03-11)."

duration: 6min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 3: Dark theme and token migration Summary

**System-following dark theme through CSS variables (unlayered prefers-color-scheme block, 20 dark chart shades, color-scheme and body canvas) with the shared UI pieces and the setup, error, progress and Categorias screens migrated to the surface, accent and danger tokens, the Control States recipes and the four-size type scale**

## Performance

- **Duration:** about 6 min
- **Completed:** 2026-12-31
- **Tasks:** 3 (3 commits)
- **Files modified:** 14 (1 created, 13 modified)

## Accomplishments
- Dark theme with no toggle and nothing stored: one unlayered `@media (prefers-color-scheme: dark)` block overrides `--color-surface`, `--color-accent`, `--color-on-accent`, `--color-danger` and the gray, red, amber and blue steps, so every existing `gray-*` class re-themes without a `dark:` prefix.
- `color-scheme: light dark` in `:root` and `<meta name="color-scheme">` in `index.html`, plus a `body` rule in the surface color so the canvas behind the cards matches (RESEARCH Pitfall 4).
- Dark `--cat-chart` for all 20 palette ids from the UI-SPEC table, after the light `[data-cat]` rule; `tests/ui/theme.test.ts` pins light and dark tokens and fails when a palette id lacks its shade or has a different hex.
- Tracer proven end to end: the tab bar's selected segment uses `bg-accent text-on-accent` and `outline-accent`, the node test, the dom tests and the built CSS (dark block and `--color-on-accent` present) all agree.
- Sheet (surfaces, sticky header, footer, `dark:backdrop:bg-black/60`), App, Header, PasteBox, ErrorScreen, ProgressSheet, CategoryForm and CategoriesScreen migrated to the tokens, with Accent, Surface and Danger recipes (hover, pressed, focus) and `font-semibold` / `text-sm` in place of `font-medium`, `font-bold` and `text-xs`.

## Task Commits

1. **Task 1: Tracer, dark theme variables reach the tab bar's selected segment** - `99cd504` (feat)
2. **Task 2: Sheet, App, Header and PasteBox on the tokens** - `213623f` (feat)
3. **Task 3: ErrorScreen, ProgressSheet, CategoryForm and CategoriesScreen on the tokens** - `687b985` (feat)

**Plan metadata:** committed in the docs(03-03) commit that follows this file.

## Files Created/Modified
- `src/index.css` - `:root` color-scheme, `body` surface rule, dark media block (tokens, grays, status steps, 20 chart shades)
- `index.html` - `color-scheme` meta
- `tests/ui/theme.test.ts` - node test of the light and dark tokens and one dark shade per palette id
- `src/ui/SegmentedControl.tsx` - selected segment `bg-accent text-on-accent`, focus `outline-accent`
- `src/ui/Sheet.tsx` - `bg-surface` surfaces, dark backdrop, accent focus on the close button
- `src/App.tsx`, `src/features/expenses/Header.tsx`, `src/features/setup/PasteBox.tsx`, `src/features/setup/ErrorScreen.tsx` - Accent and Surface recipes, accent focus, type scale
- `src/features/writes/ProgressSheet.tsx` - accent fill, Surface and Accent recipes on its buttons
- `src/features/categories/CategoryForm.tsx`, `src/features/categories/CategoriesScreen.tsx` - Accent, Surface and Danger recipes, `bg-surface` select with input-border hover, `font-semibold` labels
- `src/ui/Sheet.dom.test.tsx`, `src/features/expenses/FilterBar.dom.test.tsx` - the two assertion lines that name a migrated class (`bg-surface`, `bg-accent`)

## Decisions Made
- Accent and danger are tokens everywhere they are used, so one variable flips each in dark.
- The dark chart shades live in the dark media block and rely on source order over the light `[data-cat]` rule instead of a higher-specificity selector.
- No `useEffect` or `useLayoutEffect` was added (class-only changes), so nothing to justify under the CLAUDE.md React rule.

## Deviations from Plan

None - plan executed exactly as written.

Two notes that are not deviations. (1) The plan's task 3 step 6 asks to update tests that asserted an old class; none did, so no assertion beyond the two named in the plan changed. (2) The plan's `read_first` cites `03-RESEARCH.md` Pattern 6 and Pitfalls 4 and 5; the file exists and was read.

**Total deviations:** 0.

## Issues Encountered
None. `npm run build` prints the existing 500 kB chunk warning (accepted in D-19).

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. The only new input is the OS color-scheme preference, read by CSS alone; selectors match closed palette ids (T-03-05); no package was installed (T-03-SC).

## Next Phase Readiness
- The tokens and recipes are in place for 03-04, 03-05 and 03-06, which migrate FilterBar, the Gastos list screens and FilteredExpenses; FilterBar.dom.test.tsx still asserts `bg-black` on the Aplicar button (line 458), which 03-04 owns.
- The dark visual pass over every screen is collected in 03-11 (end-of-phase human check).

## Self-Check: PASSED

- Files exist: tests/ui/theme.test.ts and the 13 modified files; this SUMMARY.
- Commits 99cd504, 213623f, 687b985 are ancestors of HEAD.
- Full suite 52 files / 1103 tests pass; typecheck and lint clean; build output contains the dark block and `--color-on-accent`; all task acceptance greps pass (literal-class greps return 0).

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
