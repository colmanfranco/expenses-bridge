import { useId, useState } from 'react';
import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { isAssignable } from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';
import { CheckIcon, PlusIcon } from '../../ui/icons.tsx';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { CategoryForm } from '../categories/CategoryForm.tsx';

export type Scope = 'one' | 'all';

// Presentational. One tap on a chip calls onPick and the caller writes and closes (D-05, D-16),
// except in 'Todos' scope (D-02): there a chip only selects, the toggle shows `countFor(selected)`, the
// number of expenses the selected category will write, and the footer 'Guardar' commits. The scope
// toggle (D-06) shows only when the caller passes countFor; without it every pick is 'all' and one tap
// still picks (the review's draft sheet). The chips are compact tags in one wrapping group (quick
// 261231-qjx). With `onCreate` the tags end in 'Nueva categoría', which
// swaps them for the creation form; the review's draft sheet passes none (D-12). The scope toggle
// stays above the form, so a new category follows the same scope as a pick, and while the form is open
// the toggle counts every expense of the name (`countFor(null)`). `allowNone={false}` leaves the
// 'Sin categoría' chip out, for a caller where writing it would change nothing (the review's draft).
// The name and the labels are untrusted text: React text nodes only. Color goes through the literal
// class bg-(--cat) plus data-cat, never a class name built from data.
export function CategorySheet({
  name,
  currentId,
  custom,
  countFor,
  onPick,
  onCreate,
  allowNone = true,
  otherBlocked,
  onClose,
}: {
  name: string;
  currentId: string | null;
  custom: readonly Category[];
  countFor?(targetId: string | null): number;
  onPick(categoryId: string, scope: Scope): void;
  onCreate?(label: string, scope: Scope): void;
  allowNone?: boolean;
  // Whether OTHER cannot be written under this scope: Tricount keeps custom text it cannot clear, so
  // OTHER would show that text again (D-22 answer 1). Derived by the caller from its rows on every render.
  otherBlocked?(scope: Scope): boolean;
  onClose(): void;
}) {
  const hintId = useId();
  const otherHintId = `${hintId}-other`;
  const [scope, setScope] = useState<Scope>('all');
  const [creating, setCreating] = useState(false);
  // The sheet is keyed by row and mounted only while open, so it starts fresh without an effect.
  const [selected, setSelected] = useState<string | null>(currentId);
  const effectiveScope = countFor === undefined ? 'all' : scope;
  const selecting = countFor !== undefined && effectiveScope === 'all' && !creating;
  // In 'Todos' scope the chips show the selection; otherwise the category the row has now.
  const marked = countFor !== undefined && effectiveScope === 'all' ? selected : currentId;
  const pick = (categoryId: string) =>
    selecting ? setSelected(categoryId) : onPick(categoryId, effectiveScope);
  const chip =
    'inline-flex min-h-9 max-w-full items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold enabled:cursor-pointer motion-safe:transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
  // Filled chips darken on hover and again while pressed; a disabled one stays still (U3).
  const filled = 'enabled:hover:brightness-90 enabled:active:brightness-75';
  const current = 'ring-2 ring-accent ring-offset-2 ring-offset-surface';
  const otherOff = otherBlocked?.(effectiveScope) ?? false;
  const categories = allCategories(custom);
  // A category whose text Tricount refuses stays visible but cannot be picked or selected (D-11).
  const anyBlocked = categories.some((category) => !isAssignable(category));
  return (
    <Sheet
      title={es.sheetTitle(name)}
      onClose={onClose}
      footer={
        selecting ? (
          <button
            type="button"
            disabled={
              selected === null || countFor(selected) === 0 || (selected === 'OTHER' && otherOff)
            }
            onClick={() => selected !== null && onPick(selected, 'all')}
            className="min-h-11 cursor-pointer rounded bg-accent px-4 font-semibold text-on-accent motion-safe:transition-colors enabled:hover:bg-gray-700 enabled:active:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.saveScope}
          </button>
        ) : undefined
      }
    >
      {countFor !== undefined && (
        <SegmentedControl<Scope>
          className="mb-3 flex w-full"
          legend={es.scopeLegend}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'one', label: es.scopeOne },
            { value: 'all', label: es.scopeAll(name, countFor(creating ? null : selected)) },
          ]}
        />
      )}
      {creating && onCreate ? (
        <CategoryForm
          custom={custom}
          submitLabel={es.createAndAssign}
          cancelLabel={es.dontCreate}
          onSubmit={(label) => onCreate(label, effectiveScope)}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {allowNone && (
              <button
                type="button"
                aria-pressed={marked === UNCATEGORIZED_ID}
                onClick={() => pick(UNCATEGORIZED_ID)}
                className={`${chip} border border-gray-300 bg-gray-100 text-gray-900 ${filled} ${marked === UNCATEGORIZED_ID ? current : ''}`}
              >
                <span className="truncate">{es.uncategorized}</span>
                {marked === UNCATEGORIZED_ID && <CheckIcon className="shrink-0" />}
              </button>
            )}
            {categories.map((category) => {
              const blocked = !isAssignable(category);
              const otherChipOff = category.id === 'OTHER' && otherOff;
              return (
                <button
                  key={category.id}
                  type="button"
                  data-cat={category.color}
                  aria-pressed={marked === category.id}
                  disabled={blocked || otherChipOff}
                  aria-describedby={blocked ? hintId : otherChipOff ? otherHintId : undefined}
                  onClick={() => pick(category.id)}
                  className={`${chip} bg-(--cat) text-white ${filled} disabled:opacity-60 ${marked === category.id ? current : ''}`}
                >
                  <span className="truncate">{category.label}</span>
                  {marked === category.id && <CheckIcon className="shrink-0" />}
                </button>
              );
            })}
            {onCreate && (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className={`${chip} border border-dashed border-gray-500 text-gray-900 hover:bg-gray-100 active:bg-gray-200`}
              >
                <PlusIcon className="shrink-0" />
                <span className="truncate">{es.newCategory}</span>
              </button>
            )}
          </div>
          {anyBlocked && (
            <p id={hintId} className="mt-3 text-sm text-gray-700">
              {es.notAssignableHint}
            </p>
          )}
          {otherOff && (
            <p id={otherHintId} className="mt-3 text-sm text-gray-700">
              {es.otherBlockedHint}
            </p>
          )}
        </>
      )}
    </Sheet>
  );
}
