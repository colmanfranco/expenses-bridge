import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { es } from '../../i18n/es.ts';
import { CheckIcon } from '../../ui/icons.tsx';
import { Sheet } from '../../ui/Sheet.tsx';

// Presentational: one tap on a chip calls onPick and the caller writes and closes (D-05, D-16).
// The name and the labels are untrusted text: React text nodes only. Color goes through the literal
// class bg-(--cat) plus data-cat, never a class name built from data.
export function CategorySheet({
  name,
  currentId,
  custom,
  onPick,
  onClose,
}: {
  name: string;
  currentId: string | null;
  custom: readonly Category[];
  onPick(categoryId: string): void;
  onClose(): void;
}) {
  const chip =
    'inline-flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-4 text-left text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black';
  const current = 'ring-2 ring-black ring-offset-2';
  return (
    <Sheet title={es.sheetTitle(name)} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={currentId === UNCATEGORIZED_ID}
          onClick={() => onPick(UNCATEGORIZED_ID)}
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
            onClick={() => onPick(category.id)}
            className={`${chip} bg-(--cat) text-white ${currentId === category.id ? current : ''}`}
          >
            <span className="line-clamp-2">{category.label}</span>
            {currentId === category.id && <CheckIcon className="shrink-0" />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
