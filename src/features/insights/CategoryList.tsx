import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { formatEur } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { ChevronRightIcon } from '../../ui/icons.tsx';

// Gasto por categoría: one full-width button per category of the counted rows, largest first. A tap
// drills into Gastos (INS-09). The label is a text node; Sin categoría uses its fixed copy, and a
// category that no longer resolves falls back to it too. No class name is built from data.
export function CategoryList({
  totals,
  custom,
  onPick,
}: {
  totals: readonly { categoryId: string; totalMinor: number }[];
  custom: readonly Category[];
  onPick(categoryId: string): void;
}) {
  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <h2 className="text-lg leading-tight font-semibold">{es.categoryTitle}</h2>
      <ul className="mt-2">
        {totals.map(({ categoryId, totalMinor }) => (
          <li key={categoryId}>
            <button
              type="button"
              onClick={() => onPick(categoryId)}
              className="-mx-2 flex min-h-11 w-full cursor-pointer items-center gap-3 rounded px-2 py-2 text-left motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="min-w-0 flex-1 truncate font-semibold">
                {categoryId === UNCATEGORIZED_ID
                  ? es.uncategorized
                  : (categoryById(categoryId, custom)?.label ?? es.uncategorized)}
              </span>
              <span className="shrink-0 tabular-nums">{formatEur(totalMinor)}</span>
              <ChevronRightIcon />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
