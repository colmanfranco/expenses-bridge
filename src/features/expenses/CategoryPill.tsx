import type { Category } from '../../domain/categories.ts';
import type { Resolved } from '../../domain/categorize.ts';
import { es } from '../../i18n/es.ts';

// D-13 looks: a category is a solid pill, a suggestion is a dashed outline in the category color with
// a dot and a trailing '?'. `category` is null for no category and for an explicit 'none' (D-16). The label is untrusted text for a custom category: a React text
// node only, and the color comes from the literal class bg-(--cat) plus data-cat, never from a
// class name built out of data. With `onPress` the pill is a button whose accessible name states
// the source (D-13); a category Tricount stores looks like any confirmed pill and is editable (D-07).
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
  // Only the pill that is a button reads as clickable: color is the only thing that moves (U3). A
  // solid fill darkens on hover and again while pressed; a dashed or neutral pill takes the Surface
  // or Filled recipe (the button carries `group`, the hit area around the pill stays unpainted).
  const interactive = onPress !== undefined;
  const base = `inline-flex h-7 max-w-full items-center gap-1 rounded-full px-3 text-sm font-semibold${interactive ? ' motion-safe:transition' : ''}`;
  const solidPress = interactive ? ' group-hover:brightness-90 group-active:brightness-75' : '';
  const dashedPress = interactive ? ' group-hover:bg-gray-100 group-active:bg-gray-200' : '';
  const neutralPress = interactive ? ' group-hover:bg-gray-200 group-active:bg-gray-300' : '';
  const suggested = resolved.source === 'suggestion';
  const chip =
    category === null ? (
      <span className={`${base} border border-gray-300 bg-gray-100 text-gray-700${neutralPress}`}>
        <span className="truncate">{es.uncategorized}</span>
      </span>
    ) : (
      <span
        data-cat={category.color}
        className={
          suggested
            ? `${base} border-2 border-dashed border-(--cat-chart) text-gray-900${dashedPress}`
            : `${base} bg-(--cat) text-white${solidPress}`
        }
      >
        {suggested && (
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--cat-chart)" />
        )}
        <span className="truncate">{category.label}</span>
        {suggested && (
          <span aria-hidden="true" className="shrink-0 font-semibold">
            ?
          </span>
        )}
      </span>
    );
  if (onPress === undefined) return chip;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={es.pillLabel(
        category?.label ?? es.uncategorized,
        es.pillState[resolved.source],
        name,
      )}
      className="group -my-2 inline-flex max-w-full cursor-pointer py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {chip}
    </button>
  );
}
