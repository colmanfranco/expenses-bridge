import type { Category } from '../../domain/categories.ts';
import type { Resolved } from '../../domain/categorize.ts';
import { es } from '../../i18n/es.ts';
import { LockIcon } from '../../ui/icons.tsx';

// D-13 looks: a rule is a solid pill, an exception adds a white dot, a suggestion is a dashed
// outline in the category color with a dot and a trailing '?'. `category` is null for no category and for an explicit 'none' (D-16), also when the
// 'none' comes from an exception. The label is untrusted text for a custom category: a React text
// node only, and the color comes from the literal class bg-(--cat) plus data-cat, never from a
// class name built out of data. With `onPress` the pill is a button whose accessible name states
// the source (D-13); a Tricount pill is never a button and shows a lock (D-03).
export function CategoryPill({
  resolved,
  category,
  name,
  onPress,
}: {
  resolved: Resolved;
  category: Category | null;
  name: string;
  onPress?: () => void;
}) {
  const base =
    'inline-flex h-7 max-w-full items-center gap-1 rounded-full px-3 text-sm font-semibold';
  const locked = resolved.source === 'tricount';
  const suggested = resolved.source === 'suggestion';
  const chip =
    category === null ? (
      <span className={`${base} border border-gray-300 bg-gray-100 text-gray-700`}>
        {locked && <LockIcon className="shrink-0" />}
        <span className="truncate">{es.uncategorized}</span>
        {locked && <span className="sr-only">{es.lockedSuffix}</span>}
      </span>
    ) : (
      <span
        data-cat={category.color}
        className={
          suggested
            ? `${base} border-2 border-dashed border-(--cat) text-gray-900`
            : `${base} bg-(--cat) text-white`
        }
      >
        {suggested && (
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--cat)" />
        )}
        {resolved.source === 'exception' && (
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-white" />
        )}
        {locked && <LockIcon className="shrink-0" />}
        <span className="truncate">{category.label}</span>
        {suggested && (
          <span aria-hidden="true" className="shrink-0 font-semibold">
            ?
          </span>
        )}
        {locked && <span className="sr-only">{es.lockedSuffix}</span>}
      </span>
    );
  if (onPress === undefined || locked) return chip;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={es.pillLabel(
        category?.label ?? es.uncategorized,
        es.pillState[resolved.source],
        name,
      )}
      className="-my-2 inline-flex max-w-full py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
    >
      {chip}
    </button>
  );
}
