---
quick_id: 261230-pqx
phase: quick
plan: 261230-pqx
type: execute
mode: quick
wave: 1
depends_on: []
files_modified:
  - src/ui/icons.tsx
  - src/i18n/es.ts
  - src/features/expenses/Header.tsx
  - src/App.tsx
  - src/features/expenses/Header.dom.test.tsx
  - src/App.dom.test.tsx
autonomous: true
requirements: [DATA-08, DATA-09]

estimate:
  tokens: 40000
  raw_tokens: 40000
  tasks: 2
  confidence: low

must_haves:
  truths:
    - "At the very top of the tricount page, above the title, a ghost 'Volver' button (arrow-left icon + text, gray-600 text, no border or background, gray-900 on hover, 44px tall) replaces the old 'Cambiar' link and does exactly what it did: back to the paste box, remembered token cleared, every stored snapshot kept (D-03)"
    - "'Actualizado a las HH:MM' (or 'Actualizado el <día>, HH:MM') is small gray text on the SAME line as the Actualizar button, immediately to its left and vertically centered with it; the two never split onto separate lines (whitespace-nowrap, shrink-0 group)"
    - "The title sits on the left and the [update time + Actualizar] group on the right of the same row whenever the title column can keep at least 10rem; on narrower screens (343/375px phones) the group moves, still as one line, right-aligned under the title column, and nothing is pushed off-screen or squeezed"
    - "'Total gastado X €' is the line directly under the title; 'N ingresos excluidos' still shows under it when N >= 1 (DATA-09)"
    - "The header no longer shows any 'N movimientos' line"
    - "The 30 s press-time cooldown, its hint and disabled-while-fetching behave exactly as before; the no-data error screen keeps its own 'Cambiar' link unchanged"
    - "No new effect hook; npm test, npm run typecheck, npm run lint and npm run build all pass"
  artifacts:
    - path: src/ui/icons.tsx
      provides: "ArrowLeftIcon (lucide arrow-left path data, inline, no icon package)"
    - path: src/i18n/es.ts
      provides: "back: 'Volver'; the header entry-count string removed"
    - path: src/features/expenses/Header.tsx
      provides: "Volver button on top, title row (title + total | update time + Actualizar), no count line"
    - path: src/features/expenses/Header.dom.test.tsx
      provides: "DOM tests for Volver, the title row and refresh group, total under title, and no movimientos line"
  key_links:
    - from: src/features/expenses/Header.tsx
      to: src/ui/icons.tsx
      via: "import { ArrowLeftIcon } rendered inside the Volver button"
    - from: src/App.tsx
      to: src/features/expenses/Header.tsx
      via: "onChange={change} (the same D-03 handler the Cambiar link used) now fires from the Volver button"
---

<objective>
Rearrange the tricount page header (UI in Spanish, code in English). Today it stacks: title; a row with [↻ Actualizar] + "Actualizado a las 18:13" + a "Cambiar" text link; "Total gastado 41.468,50 €"; "958 movimientos". After this plan it reads, top to bottom: a ghost "← Volver" back button; then one row with the title (and "Total gastado" under it) on the left and the group ["Actualizado a las HH:MM" ↻ Actualizar] on the right. The "N movimientos" line is gone.

Purpose: the user called the header messy. They asked for a back button at the top, Actualizar on the title's row with the update time on its left, the total under the title and no transaction count.
Output: ArrowLeftIcon, the reworked Header, the es.ts label change, updated Header and App DOM tests.

Locked decisions (from the user via the orchestrator), cited as LD-1 to LD-7:
- LD-1: at the very top, above the title, replace the "Cambiar" link with a ghost back-style button: arrow-left icon + "Volver", muted text, no border/background, hover to foreground. Same action as Cambiar.
- LD-2: title on the left, Actualizar on the right, same row. On mobile (343px) a long title wraps without pushing the button off-screen (min-w-0 on the title side, shrink-0 on the button side).
- LD-3 (user correction, replaces "under the button"): "Actualizado a las HH:MM" sits on the SAME line as the Actualizar button, immediately to its LEFT, as small muted text vertically centered with the button. The right group is shrink-0, and the timestamp uses whitespace-nowrap and text-xs. The press-time cooldown is unchanged.
- LD-4: "Total gastado X €" directly under the title.
- LD-5: remove the "N movimientos" line.
- LD-6: update header tests so the suite stays green; add a test that Volver triggers the same change action and that "movimientos" no longer renders.
- LD-7: no new useEffect; surgical changes; match existing Tailwind patterns.

Deviation 1 (icon): the description asks for the lucide ArrowLeft icon and a shadcn Button variant="ghost" "if available". Neither exists in this repo: lucide-react and shadcn are not installed. src/ui/icons.tsx is the established pattern ("Inline 16px icons, no icon package") and already holds lucide-style ChevronLeft/Right, Close, Check, Plus and Lock. Per Occam (existing project pattern before a new dependency), ArrowLeftIcon is added to that module with lucide's arrow-left path data. The glyph is identical and no package is installed. The ghost look is plain Tailwind classes on a native button.

Deviation 2 (343px fit, flagged for the user): measured from the font sizes, the right group needs about 242px: "Actualizado a las 18:13" at text-xs is about 132px, plus an 8px gap, plus the "↻ Actualizar" button at about 102px. A 343px screen has 311px of content width (p-4). Forcing one line would leave the title column about 57px, so a 24px bold title like "Despeses Pescanova" would break mid-word over about 5 lines. The plan therefore keeps LD-3 at every width: time and button always share one line, time on the left. It keeps LD-2 whenever the title column can have at least 10rem (about 446px viewport and up, including desktop). Below that, the title row wraps: the [time + Actualizar] group drops, still as a single line, right-aligned under the title and total. Nothing is pushed off-screen. Alternatives if the user wants the button beside the title on phones too: (a) an icon-only ↻ refresh button below the sm breakpoint, or (b) force one line and accept a very narrow, mid-word-wrapped title. Changing between these is a few classes in Header.tsx (reversible).

Shape: Task 1 is the tracer: icon, label, Header, App wiring and Header tests, i.e. the whole visible change end to end. Task 2 aligns the App-level DOM tests and runs every gate.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@src/features/expenses/Header.tsx
@src/features/expenses/Header.dom.test.tsx
@src/ui/icons.tsx
@src/App.tsx

Facts observed at planning time (HEAD 05a9ddb):
- Header.tsx renders, in order:
  - the h1;
  - a `flex flex-wrap` row holding the refresh button (classes `rounded border border-gray-300 px-2 py-1 disabled:opacity-50`, glyph span aria-hidden + label), the update-time span (`text-gray-600`) and the Cambiar link button (`text-blue-700 underline`, label from the `change` key);
  - the tooSoon hint;
  - the total paragraph (`text-lg font-semibold`);
  - a count paragraph holding the entry-count span and, when the count is >= 1, the income-excluded span;
  - the actions div;
  - two warning paragraphs.
- The entry-count prop is declared in Header Props (line 17), destructured (line 35) and passed from App.tsx line 85. Its i18n function (es.ts line 38, '1 movimiento' / 'N movimientos') is read only by Header.
- App.tsx lines 59-61 also use the `change` label ('Cambiar', es.ts line 91), on the no-data error screen. That screen is out of scope and keeps it.
- Header uses no effect hook today. Its cooldown is judged at press time against the previous accepted press (D-21, 30 s).
- Tailwind 4.3.5: `wrap-break-word` is the overflow-wrap utility (`break-words` is only a legacy alias). The focus ring pattern used elsewhere is `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black`.
- Tests that need changes:
  - Header.dom.test.tsx: the count assertions, the Cambiar click, the `header > div` structure test, and the 'Cambiar in the app' describe.
  - App.dom.test.tsx: lines 99-111 ('11 movimientos'), and the header Cambiar clicks at lines 271/284 and 305.
  - App.dom.test.tsx line 380 clicks the error-screen Cambiar and must stay as is.
- Node: prefix commands with `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH;` (Node 26 is installed there; prior quick plans used it).
</context>

<tasks>

<task type="tracer" tdd="true">
  <name>Task 1: Volver button on top, title row with the update time left of Actualizar, total under title, no count line</name>
  <files>src/ui/icons.tsx, src/i18n/es.ts, src/features/expenses/Header.tsx, src/App.tsx, src/features/expenses/Header.dom.test.tsx</files>
  <behavior>
    - Volver (LD-1, LD-6):
      - A button with the exact accessible name "Volver" renders.
      - It comes before the title heading in document order: volver.compareDocumentPosition(heading) has Node.DOCUMENT_POSITION_FOLLOWING.
      - It contains an svg with aria-hidden="true".
      - Clicking it calls onChange exactly once.
    - No button named "Cambiar" renders in the header (LD-1).
    - The heading and the Actualizar button are inside the same title-row element: heading.closest('header > div') contains the Actualizar button (LD-2).
    - Update time (LD-3):
      - The element whose text matches /^Actualizado a las \d{2}:\d{2}$/ has the Actualizar button as its nextElementSibling, i.e. it sits immediately to the button's left in the same group.
      - That group (the button's parentElement) does not contain the heading.
    - For totalSpentMinor 123_450, heading.nextElementSibling has text matching /^Total gastado 1\.234,50\s€$/ (LD-4).
    - With default props (warnings 0), screen.queryByText(/movimiento/) is null (LD-5, LD-6).
    - Actions:
      - With actions, the Categorías button follows the total paragraph in document order and the header has exactly 2 direct div children.
      - Without actions it has exactly 1 (the title row).
    - Unchanged and still passing: the income-excluded it.each (0 / 1 / 3), the cooldown test, disabled-while-fetching, glyph aria-hidden, both update-time format tests, the four warning tests, the title test.
    - The 'Cambiar in the app' describe is renamed 'Volver in the app', and its two tests click the button named "Volver". Every assertion in them stays: paste box shown, token null in the store and in eb:app, eb:snap kept; a late refresh does not re-remember the token.
  </behavior>
  <action>
RED first in src/features/expenses/Header.dom.test.tsx (LD-6):
- Remove the entry-count key from baseProps and from the renderHeader overrides used by the count tests.
- Replace 'shows the total spent and the entry count' with 'shows the total spent directly under the title and no entry count'. It holds the heading.nextElementSibling total check and the queryByText(/movimiento/) null check from the behavior list.
- Delete 'uses the singular for one entry'.
- In 'shows a zero total and no entries for an empty tricount', keep only the zero-total assertion and rename it 'shows a zero total for an empty tricount'.
- Rewrite 'renders its actions under the count line, and no extra row without them' as 'renders its actions under the total, and no extra row without them', with the document-order and header > div count checks from the behavior list.
- Replace 'calls onChange when Cambiar is pressed' with 'calls onChange when Volver at the top is pressed'. It checks the name, the order, the aria-hidden svg, the single call, and that no "Cambiar" button renders.
- Add 'shows the update time just left of Actualizar on the title row', with the closest('header > div'), nextElementSibling and parentElement checks.
- Rename the describe 'Cambiar in the app' to 'Volver in the app', and change its two findByRole button names from 'Cambiar' to 'Volver'. Also replace "after Cambiar" with "after Volver" in the second test's name. Keep all assertions.
Run `npx vitest run src/features/expenses/Header.dom.test.tsx` and see the new cases fail.

GREEN:
1. src/ui/icons.tsx: add `export function ArrowLeftIcon({ className }: IconProps)` right after ChevronRightIcon. Build it on the existing Icon wrapper with two path elements: d="m12 19-7-7 7-7" and d="M19 12H5" (lucide arrow-left path data; no icon package is added, see Deviation 1). Icon already sets aria-hidden="true".
2. src/i18n/es.ts:
   - Add `back: 'Volver',` on the line after the `change` key (line 91).
   - Keep the `change` key: App.tsx's no-data error screen still uses it.
   - Delete the movimiento-count function key at line 38 (the one returning '1 movimiento' / `${n} movimientos`); after this task nothing reads it.
   - Leave the other "movimiento" strings (lines 64 and 161) alone.
3. src/features/expenses/Header.tsx:
   - Import ArrowLeftIcon from '../../ui/icons.tsx'.
   - In Props, delete the entry-count field and remove it from the destructured parameters. Update the `actions` comment to "Extra controls in a row under the title row."
   - Inside the existing `<header className="space-y-1">`, render in this order:
     a. (LD-1) The back button:
        - type="button", onClick={onChange}.
        - className "-ml-2 inline-flex min-h-11 items-center gap-1 rounded px-2 text-sm text-gray-600 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black".
        - Children: an ArrowLeftIcon element followed by {es.back}.
        - No border, no background. min-h-11 keeps the 44px phone touch target used elsewhere (D-09); -ml-2 lines the arrow up with the page edge.
     b. (LD-2, LD-3) The title row: a div with className "flex flex-wrap items-start gap-x-3 gap-y-2" holding two children:
        - Left column: a div with className "min-w-0 grow basis-40". The 10rem basis is what makes the row wrap instead of squeezing the title (Deviation 2). Do not use flex-1 here: it sets a 0% basis, so the row would never wrap. Inside it, in order:
          - the h1 with className "text-2xl font-bold wrap-break-word" and {title};
          - directly after it (LD-4), the existing total paragraph, unchanged (className "text-lg font-semibold", es.totalSpent(formatEur(totalSpentMinor)));
          - then, only when incomeExcludedCount >= 1, a paragraph with className "text-sm text-gray-600" holding es.incomeExcluded(incomeExcludedCount). This is the income count moved from the deleted count line. It is kept, not removed (DATA-09).
        - Right group: a div with className "ml-auto flex shrink-0 items-center gap-2". ml-auto keeps it right-aligned both beside the title and when it wraps under it. Inside it, in this order:
          - (LD-3) a span with className "whitespace-nowrap text-xs text-gray-600" holding the same updatedToday/updatedOn conditional the old span held;
          - then the existing refresh button with the same type, onClick={refresh}, disabled={isFetching} and children (glyph span aria-hidden + es.refresh). Its className is the current one plus "whitespace-nowrap text-sm", because the old row that set text-sm is gone.
          - items-center vertically centers the time with the button.
     c. The tooSoon hint paragraph, unchanged (role="status").
     d. The actions div, unchanged.
     e. Both warning paragraphs, unchanged.
   - Delete the old flex-wrap row (refresh button + time span + Cambiar link) and the old count paragraph (LD-5).
   - Do not touch REFRESH_COOLDOWN_MS, its D-21 comment, readClock, the lastRefreshAt/tooSoon state, `updated` or the refresh() function (LD-3). Add no hook of any kind (LD-7).
4. src/App.tsx: delete the entry-count prop line (line 85) from the Header element. Nothing else changes in App.tsx:
   - the error screen at lines 50-62 keeps its Cambiar link;
   - normalize.ts keeps its ledger entry-count field, which domain tests and the D-18 policy still use.

Header tests pass after GREEN. App.dom.test.tsx is fixed in Task 2. Until then, its header-Cambiar and '11 movimientos' cases are expected to fail, so this task's verify runs only the Header file.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run src/features/expenses/Header.dom.test.tsx && npm run typecheck && test "$(LC_ALL=C grep -cE '^export function ArrowLeftIcon\(' src/ui/icons.tsx)" -ge 1 && test "$(LC_ALL=C grep -cF "import { ArrowLeftIcon } from '../../ui/icons.tsx';" src/features/expenses/Header.tsx)" -ge 1 && test "$(LC_ALL=C grep -cF "back: 'Volver'," src/i18n/es.ts)" -ge 1 && test "$(LC_ALL=C grep -cE '^[[:space:]]*entries:' src/i18n/es.ts)" -eq 0 && test "$(LC_ALL=C grep -cE '(^|[^[:alnum:]_])entryCount([^[:alnum:]_]|$)' src/features/expenses/Header.tsx)" -eq 0 && test "$(LC_ALL=C grep -cE '(^|[^[:alnum:]_])entryCount([^[:alnum:]_]|$)' src/App.tsx)" -eq 0 && test "$(LC_ALL=C grep -c 'es\.change' src/features/expenses/Header.tsx)" -eq 0 && test "$(LC_ALL=C grep -c 'min-w-0' src/features/expenses/Header.tsx)" -ge 1 && test "$(LC_ALL=C grep -c 'shrink-0' src/features/expenses/Header.tsx)" -ge 1 && test "$(LC_ALL=C grep -c 'whitespace-nowrap' src/features/expenses/Header.tsx)" -ge 1 && test "$(LC_ALL=C grep -c 'basis-40' src/features/expenses/Header.tsx)" -ge 1 && test "$(LC_ALL=C grep -c 'es\.change' src/App.tsx)" -ge 1</automated>
    Gate baselines:
    - ArrowLeftIcon export in icons.tsx [HEAD=0 EXPECT>=1 @05a9ddb]
    - ArrowLeftIcon import in Header.tsx [HEAD=0 EXPECT>=1 @05a9ddb]
    - back: 'Volver', in es.ts [HEAD=0 EXPECT>=1 @05a9ddb]
    - entries key line in es.ts [HEAD=1 EXPECT==0 @05a9ddb]
    - entry-count identifier in Header.tsx [HEAD=3 EXPECT==0 @05a9ddb]
    - entry-count identifier in App.tsx [HEAD=1 EXPECT==0 @05a9ddb]
    - change label in Header.tsx [HEAD=1 EXPECT==0 @05a9ddb]
    - min-w-0 in Header.tsx [HEAD=0 EXPECT>=1 @05a9ddb]
    - shrink-0 in Header.tsx [HEAD=0 EXPECT>=1 @05a9ddb]
    - whitespace-nowrap in Header.tsx [HEAD=0 EXPECT>=1 @05a9ddb]
    - basis-40 in Header.tsx [HEAD=0 EXPECT>=1 @05a9ddb]
    - change label in App.tsx [HEAD=1 EXPECT>=1 @05a9ddb GUARD MUTATION: deleting the no-data error screen's Cambiar link from src/App.tsx makes the count 0 and the gate fail]. This guards that the error screen is left alone. It does not prove a deliverable.
  </verify>
  <done>Header renders, in order:
- the ghost Volver button (arrow icon, calls onChange);
- a title row with, on the left, the title, the total and (when any) the income-excluded count, and on the right a single-line group ["Actualizado a las HH:MM" ↻ Actualizar] that wraps under the title only when the title column would drop below 10rem;
- the cooldown hint, the actions and the warnings.
There is no count line and no Cambiar link in the header. App passes no entry count. Header.dom.test.tsx is fully green, typecheck is clean, and every grep gate holds.</done>
</task>

<task type="auto">
  <name>Task 2: Align App-level DOM tests with the new header and run every gate</name>
  <files>src/App.dom.test.tsx</files>
  <action>
In src/App.dom.test.tsx (LD-6), change only the header-related lines:
- Line 99: rename '(a) loads the allowlisted tricount and shows its title and entry count' to '(a) loads the allowlisted tricount and shows its title and total'.
- Lines 110-111:
  - Replace the comment with "// The header shows no entry count (quick 261230-pqx)."
  - Replace the '11 movimientos' getByText assertion with expect(screen.queryByText('11 movimientos')).toBeNull().
  - Keep the Total gastado 930,50 €, '1 ingreso excluido', Todos and upstreamCalls assertions as they are.
- Line 271: rename 'shows the expenses when storage is full and Cambiar still leaves the tricount' to '... and Volver still leaves the tricount'.
- Line 284: change the button name 'Cambiar' to 'Volver'.
- Line 305: change the button name 'Cambiar' to 'Volver'. This test seeds a stored snapshot, so the header renders while the refresh is pending.
- Line 380: leave it. That test is the no-data error screen (403 TOKEN_NOT_ALLOWED with nothing stored), which still shows the Cambiar link.
Change no other assertion. Then:
- Run the whole suite, typecheck, lint and build.
- If biome reports only formatting on files this plan touched, run `npx biome check --write` on those files and re-run lint.
- Check that no effect hook was added in non-test src since 05a9ddb (CLAUDE.md React rule). If one somehow was, run react-tips:no-unnecessary-effects on it and remove it.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npm test && npm run typecheck && npm run lint && npm run build && test "$(LC_ALL=C grep -cF "name: 'Volver' }" src/App.dom.test.tsx)" -ge 2 && D=$(git diff 05a9ddb -- src ':!*.test.*') && test "$(printf '%s\n' "$D" | LC_ALL=C grep -cE '^\+.*\b(useEffect|useLayoutEffect)\(')" -eq 0</automated>
    Gate baselines:
    - Volver button names in App.dom.test.tsx [HEAD=0 EXPECT>=2 @05a9ddb]. The error-screen test at line 380 keeps its Cambiar name, and the npm test run proves it still finds that link.
    - added effect-hook lines in non-test src since 05a9ddb [HEAD=0 EXPECT==0 @05a9ddb GUARD MUTATION: adding any effect-hook call line to src/features/expenses/Header.tsx makes the count 1 and the gate fail]. This is a regression guard for the React rule. It does not prove a deliverable.
    <human-check>
    Run `npm run dev` with the real tricount.
    - At any width: "← Volver" sits at the top left in gray with no border, and turns darker on hover or tap. "Actualizado a las HH:MM" is small and gray, on the same line as "↻ Actualizar", immediately to its left and vertically centered with it. The two never split. "Total gastado" is directly under the title, and there is no "958 movimientos" line.
    - At a wide width (desktop, or 450px and up): "Despeses Pescanova" is on the left and the [time ↻ Actualizar] group is on the right of the same row.
    - At 343px and 375px: the [time ↻ Actualizar] group sits right-aligned on its own line under the title and total (Deviation 2). The title is never broken mid-word, and nothing is cut off or off-screen.
    - Tapping Volver returns to the paste-link screen.
    - Pressing Actualizar twice within 30 s shows "Espera unos segundos antes de volver a actualizar".
    </human-check>
  </verify>
  <done>App.dom.test.tsx clicks Volver for the header, still clicks Cambiar on the error screen, and asserts no '11 movimientos'. npm test, typecheck, lint and build all pass. No effect hook was added.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| proxy snapshot -> browser render | The tricount title comes from Tricount (untrusted text) and still renders in the h1 |
| Volver -> app store / localStorage | The button clears the remembered token through the existing change handler |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-pqx-01 | Tampering | Header h1 title | low | mitigate | The title stays a React text node inside the h1. No raw-HTML rendering is added; only classes and position change |
| T-pqx-02 | Information disclosure | Volver handler (App.tsx change) | low | mitigate | Volver calls the same onChange, the D-03 handler that clears only the remembered token and keeps snapshots. The 'Volver in the app' tests keep asserting that eb:app activeToken is null, that eb:snap is kept, and that a late refresh does not re-remember the token |
| T-pqx-03 | Denial of service | Actualizar button | low | accept | The D-21 30 s press-time cooldown and disabled-while-fetching are untouched, and the existing cooldown test keeps passing, so the button cannot burst upstream calls (Tricount 429) |
</threat_model>

<verification>
- `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npm test` passes with the updated Header and App DOM tests.
- `npm run typecheck`, `npm run lint` and `npm run build` are clean.
- `git diff 05a9ddb -- src ':!*.test.*'` adds no effect-hook call.
- Task 1 implements LD-1 to LD-5 and LD-7. LD-6 is covered by Task 1 (Header tests) and Task 2 (App tests). LD-7 is also guarded by Task 2's effect gate.
</verification>

<success_criteria>
- The tricount page opens with a ghost "← Volver" button above the title, and it behaves exactly like the old Cambiar link.
- "Actualizado a las HH:MM" is always on the same line as Actualizar, immediately to its left.
- The [time + Actualizar] group sits beside the title when there is room. On phones it sits right-aligned under the title, without squeezing the title or going off-screen.
- "Total gastado" is directly under the title, the income-excluded count still shows when present, and there is no "movimientos" line.
- The no-data error screen is unchanged.
- All automated gates pass, and the 343/375px human check is recorded for end-of-phase verification.
</success_criteria>

<output>
Create `.planning/quick/261230-pqx-rearrange-the-tricount-page-header-volve/261230-pqx-SUMMARY.md` when done
</output>
