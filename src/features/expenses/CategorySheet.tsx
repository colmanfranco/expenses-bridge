import { useState } from 'react';
import {
  allCategories,
  type Category,
  type PaletteId,
  UNCATEGORIZED_ID,
} from '../../domain/categories.ts';
import { es } from '../../i18n/es.ts';
import { CheckIcon, PlusIcon } from '../../ui/icons.tsx';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { CategoryForm } from '../categories/CategoryForm.tsx';

export type Scope = 'one' | 'all';

// Presentational: one tap on a chip calls onPick and the caller writes and closes (D-05, D-16).
// The scope toggle (D-06) shows only when the caller passes scopeCount; without it every pick is 'all'.
// With `onCreate` the chips end in 'Nueva categoría', which swaps them for the creation form; the
// review's draft sheet passes none (D-12). The scope toggle stays above the form, so a new category
// follows the same scope as a pick.
// The name and the labels are untrusted text: React text nodes only. Color goes through the literal
// class bg-(--cat) plus data-cat, never a class name built from data.
export function CategorySheet({
  name,
  currentId,
  custom,
  scopeCount,
  onPick,
  onCreate,
  onClose,
}: {
  name: string;
  currentId: string | null;
  custom: readonly Category[];
  scopeCount?: number;
  onPick(categoryId: string, scope: Scope): void;
  onCreate?(label: string, color: PaletteId, scope: Scope): void;
  onClose(): void;
}) {
  const [scope, setScope] = useState<Scope>('all');
  const [creating, setCreating] = useState(false);
  const effectiveScope = scopeCount === undefined ? 'all' : scope;
  const pick = (categoryId: string) => onPick(categoryId, effectiveScope);
  const chip =
    'inline-flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-4 text-left text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black';
  const current = 'ring-2 ring-black ring-offset-2';
  return (
    <Sheet title={es.sheetTitle(name)} onClose={onClose}>
      {scopeCount !== undefined && (
        <SegmentedControl<Scope>
          className="mb-3 flex w-full"
          legend={es.scopeLegend}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'one', label: es.scopeOne },
            { value: 'all', label: es.scopeAll(name, scopeCount) },
          ]}
        />
      )}
      {creating && onCreate ? (
        <CategoryForm
          custom={custom}
          submitLabel={es.createAndAssign}
          cancelLabel={es.dontCreate}
          onSubmit={(label, color) => onCreate(label, color, effectiveScope)}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={currentId === UNCATEGORIZED_ID}
            onClick={() => pick(UNCATEGORIZED_ID)}
            className={`${chip} bg-gray-100 text-gray-900 ${currentId === UNCATEGORIZED_ID ? current : ''}`}
          >
            <span className="line-clamp-2">{es.uncategorized}</span>
            {currentId === UNCATEGORIZED_ID && <CheckIcon className="shrink-0" />}
          </button>
          {allCategories(custom).map((category) => (
            <button
              key={category.id}
              type="button"
              data-cat={category.color}
              aria-pressed={currentId === category.id}
              onClick={() => pick(category.id)}
              className={`${chip} bg-(--cat) text-white ${currentId === category.id ? current : ''}`}
            >
              <span className="line-clamp-2">{category.label}</span>
              {currentId === category.id && <CheckIcon className="shrink-0" />}
            </button>
          ))}
          {onCreate && (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className={`${chip} justify-center border-2 border-dashed border-gray-500 text-gray-900`}
            >
              <PlusIcon className="shrink-0" />
              <span className="line-clamp-2">{es.newCategory}</span>
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
