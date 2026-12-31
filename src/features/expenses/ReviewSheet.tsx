import { useState } from 'react';
import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import type { PendingName } from '../../domain/categorize.ts';
import { formatEur } from '../../domain/format.ts';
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
  const [ticked, setTicked] = useState<ReadonlySet<string>>(
    () => new Set(pending.map((name) => name.nameKey)),
  );

  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [draftTarget, setDraftTarget] = useState<PendingName | null>(null);

  const effectiveId = (name: PendingName) => drafts.get(name.nameKey) ?? name.categoryId;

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

  const allTicked = ticked.size === pending.length;

  const confirm = () =>
    onConfirm(
      pending
        .filter((name) => ticked.has(name.nameKey))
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
                  onClick={() =>
                    setTicked(allTicked ? new Set() : new Set(pending.map((name) => name.nameKey)))
                  }
                  className="min-h-11 text-sm underline"
                >
                  {allTicked ? es.selectNone : es.selectAll}
                </button>
              </div>
              <button
                type="button"
                disabled={ticked.size === 0}
                onClick={confirm}
                className="min-h-11 rounded bg-black px-4 font-semibold text-white disabled:opacity-40"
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
                    {names.map((name) => (
                      <li
                        key={name.nameKey}
                        className="flex items-center justify-between gap-3 border-b border-gray-100"
                      >
                        <label className="flex min-h-11 min-w-0 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={ticked.has(name.nameKey)}
                            onChange={() => toggle(name.nameKey)}
                            className="size-6 shrink-0 accent-black"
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
                      </li>
                    ))}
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
