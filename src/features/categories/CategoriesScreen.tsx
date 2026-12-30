import { useMemo, useState } from 'react';
import { type Category, PREDEFINED_CATEGORIES } from '../../domain/categories.ts';
import { categorizeRows, categoryUsage } from '../../domain/categorize.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { CategoryForm } from './CategoryForm.tsx';

// Every category with how many expenses use it (CAT-07). The labels are untrusted text: React text
// nodes only. The color goes through the literal class bg-(--cat) plus data-cat, never a class name
// built from data.
export function CategoriesScreen({
  token,
  ledger,
  onClose,
}: {
  token: string;
  ledger: Ledger;
  onClose(): void;
}) {
  const tags = useTags(token);
  const createCategory = useTagsStore((s) => s.createCategory);
  const [creating, setCreating] = useState(false);
  const usage = useMemo(
    () => categoryUsage(categorizeRows(ledger.rows, tags)),
    [ledger.rows, tags],
  );

  function row(category: Category) {
    return (
      <li key={category.id} className="flex items-center gap-3 py-2">
        <span
          data-cat={category.color}
          aria-hidden="true"
          className="size-4 shrink-0 rounded-full bg-(--cat)"
        />
        <span className="min-w-0 flex-1 truncate">{category.label}</span>
        <span className="shrink-0 text-sm text-gray-600">
          {es.usage(usage.get(category.id)?.total ?? 0)}
        </span>
      </li>
    );
  }

  return (
    <Sheet title={es.categoriesTitle} variant="full" onClose={onClose}>
      {creating ? (
        <CategoryForm
          custom={tags.customCategories}
          submitLabel={es.createCategory}
          cancelLabel={es.dontCreate}
          onSubmit={(label, color) => {
            // No assignment: the category only exists until the user tags something with it. The id
            // is random so categories made at the same time on two devices never collide.
            createCategory(token, { id: `cus:${crypto.randomUUID()}`, label, color }, null);
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="min-h-11 rounded bg-black px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
          >
            {es.newCategory}
          </button>
          <section className="space-y-1">
            <h3 className="text-lg font-semibold">{es.predefined}</h3>
            <p className="text-sm text-gray-600">{es.predefinedHelp}</p>
            <ul className="divide-y divide-gray-200">{PREDEFINED_CATEGORIES.map(row)}</ul>
          </section>
          <section className="space-y-1">
            <h3 className="text-lg font-semibold">{es.customSection}</h3>
            {tags.customCategories.length === 0 ? (
              <p className="text-sm text-gray-600">{es.noCustom}</p>
            ) : (
              <ul className="divide-y divide-gray-200">{tags.customCategories.map(row)}</ul>
            )}
          </section>
        </div>
      )}
    </Sheet>
  );
}
