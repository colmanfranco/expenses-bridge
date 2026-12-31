import { useId, useState } from 'react';
import {
  allCategories,
  type Category,
  categoryById,
  UNCATEGORIZED_ID,
} from '../../domain/categories.ts';
import type { PendingName } from '../../domain/categorize.ts';
import { formatEur } from '../../domain/format.ts';
import { isAssignable } from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { CategoryPill } from './CategoryPill.tsx';
import { CategorySheet } from './CategorySheet.tsx';

type Choice = { nameKey: string; categoryId: string };

// D-12: pending suggestions grouped by suggested category in catalog order, every name ticked by
// default. Nothing is written before the footer button: a retarget lives in `drafts` (a Map, so a
// name such as 'constructor' is safe) until then. The draft sheet offers no 'Sin categoría': writing it
// to an untagged expense changes nothing and the suggestion would return. The parent mounts this sheet only while it is
// open, so ticks and drafts start fresh each time without an effect. Names and labels are untrusted
// text: React text nodes only, and color goes through the literal class bg-(--cat) plus data-cat.
export function ReviewSheet({
  pending,
  custom,
  onConfirm,
  onClose,
}: {
  pending: readonly PendingName[];
  custom: readonly Category[];
  onConfirm(choices: Choice[]): void;
  onClose(): void;
}) {
  const hintId = useId();
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [draftTarget, setDraftTarget] = useState<PendingName | null>(null);

  const effectiveId = (name: PendingName) => drafts.get(name.nameKey) ?? name.categoryId;

  // D-11, D-05: a suggestion of a category Tricount refuses is listed and counted, but cannot be
  // confirmed until another category is drafted for it. Sin categoría writes nothing and always passes.
  const assignable = (name: PendingName) => {
    const id = effectiveId(name);
    if (id === UNCATEGORIZED_ID) return true;
    const category = categoryById(id, custom);
    return category !== null && isAssignable(category);
  };
  const assignableKeys = () => pending.filter(assignable).map((name) => name.nameKey);

  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(assignableKeys()));

  const toggle = (nameKey: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(nameKey)) next.add(nameKey);
      return next;
    });

  // A name drafted to 'Sin categoría' lands in a final neutral group (category null).
  const groups: { id: string; category: Category | null; names: PendingName[] }[] = [
    ...allCategories(custom).map((category) => ({
      id: category.id,
      category,
      names: pending.filter((name) => effectiveId(name) === category.id),
    })),
    {
      id: UNCATEGORIZED_ID,
      category: null,
      names: pending.filter((name) => effectiveId(name) === UNCATEGORIZED_ID),
    },
  ].filter((group) => group.names.length > 0);

  const allTicked = assignableKeys().length > 0 && ticked.size === assignableKeys().length;

  const confirm = () =>
    onConfirm(
      pending
        .filter((name) => ticked.has(name.nameKey) && assignable(name))
        .map((name) => ({ nameKey: name.nameKey, categoryId: effectiveId(name) })),
    );

  return (
    <>
      <Sheet
        title={es.reviewTitle}
        onClose={onClose}
        variant="full"
        footer={
          pending.length === 0 ? undefined : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-sm">{es.selectedCount(ticked.size, pending.length)}</span>
                <button
                  type="button"
                  onClick={() => setTicked(allTicked ? new Set() : new Set(assignableKeys()))}
                  className="-mx-2 min-h-11 cursor-pointer rounded px-2 text-sm underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {allTicked ? es.selectNone : es.selectAll}
                </button>
              </div>
              <button
                type="button"
                disabled={ticked.size === 0}
                onClick={confirm}
                className="min-h-11 cursor-pointer rounded bg-accent px-4 font-semibold text-on-accent motion-safe:transition-colors enabled:hover:bg-gray-700 enabled:active:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {es.confirmSelected}
              </button>
            </div>
          )
        }
      >
        {pending.length === 0 ? (
          <p className="text-gray-600">{es.noPending}</p>
        ) : (
          <>
            <p className="text-sm text-gray-600">{es.reviewHint}</p>
            <div className="mt-3 space-y-4">
              {groups.map(({ id, category, names }) => (
                <section key={id}>
                  <h3
                    data-cat={category?.color}
                    className="flex items-center gap-2 text-lg font-semibold"
                  >
                    <span
                      aria-hidden="true"
                      className={`size-2 shrink-0 rounded-full ${category === null ? 'bg-gray-400' : 'bg-(--cat)'}`}
                    />
                    {category?.label ?? es.uncategorized}
                    <span className="text-sm font-normal text-gray-600">
                      {es.namesCount(names.length)}
                    </span>
                  </h3>
                  <ul>
                    {names.map((name) => {
                      const blocked = !assignable(name);
                      const rowHintId = `${hintId}-${pending.indexOf(name)}`;
                      return (
                        <li
                          key={name.nameKey}
                          className="flex flex-wrap items-center justify-between gap-x-3 border-b border-gray-100"
                        >
                          <label className="flex min-h-11 min-w-0 items-center gap-3">
                            <input
                              type="checkbox"
                              checked={ticked.has(name.nameKey)}
                              disabled={blocked}
                              aria-describedby={blocked ? rowHintId : undefined}
                              onChange={() => toggle(name.nameKey)}
                              className="size-6 shrink-0 cursor-pointer accent-(--color-accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{name.label}</span>
                              <span className="block text-sm text-gray-600">
                                {es.timesTotal(name.count, formatEur(name.totalMinor))}
                              </span>
                            </span>
                          </label>
                          <span className="max-w-[45%] shrink-0">
                            <CategoryPill
                              resolved={{
                                categoryId: effectiveId(name),
                                source: category === null ? 'none' : 'suggestion',
                              }}
                              category={category}
                              name={name.label}
                              onPress={() => setDraftTarget(name)}
                            />
                          </span>
                          {blocked && (
                            <span
                              id={rowHintId}
                              className="basis-full pb-2 pl-9 text-sm text-gray-700"
                            >
                              {es.notAssignableRow}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </Sheet>
      {draftTarget !== null && (
        <CategorySheet
          key={draftTarget.nameKey}
          name={draftTarget.label}
          currentId={drafts.get(draftTarget.nameKey) ?? null}
          custom={custom}
          allowNone={false}
          onPick={(categoryId) => {
            setDrafts(new Map(drafts).set(draftTarget.nameKey, categoryId));
            setTicked(new Set(ticked).add(draftTarget.nameKey));
            setDraftTarget(null);
          }}
          onClose={() => setDraftTarget(null)}
        />
      )}
    </>
  );
}
