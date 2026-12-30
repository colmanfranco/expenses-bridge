import type { Category } from '../../domain/categories.ts';
import type { Resolved } from '../../domain/categorize.ts';
import { es } from '../../i18n/es.ts';

// D-13 looks. `category` is null for no category and for an explicit 'none' (D-16), also when the
// 'none' comes from an exception. The label is untrusted text for a custom category: a React text
// node only, and the color comes from the literal class bg-(--cat) plus data-cat, never from a
// class name built out of data.
export function CategoryPill({
  resolved,
  category,
}: {
  resolved: Resolved;
  category: Category | null;
}) {
  const base =
    'inline-flex h-7 max-w-full items-center gap-1 rounded-full px-3 text-sm font-semibold';
  if (category === null) {
    return (
      <span className={`${base} border border-gray-300 bg-gray-100 text-gray-700`}>
        <span className="truncate">{es.uncategorized}</span>
      </span>
    );
  }
  return (
    <span data-cat={category.color} className={`${base} bg-(--cat) text-white`}>
      {resolved.source === 'exception' && (
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-white" />
      )}
      <span className="truncate">{category.label}</span>
      {resolved.source === 'tricount' && <span className="sr-only">{es.lockedSuffix}</span>}
    </span>
  );
}
