import { useState } from 'react';
import { allCategories, type Category, categoryById } from '../../domain/categories.ts';
import type { PendingName } from '../../domain/categorize.ts';
import { formatEur } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { CategoryPill } from './CategoryPill.tsx';

type Choice = { nameKey: string; categoryId: string };

// D-12: pending suggestions grouped by suggested category in catalog order, every name ticked by
// default. Nothing is written before the footer button; the parent mounts this sheet only while it
// is open, so the ticks start fresh each time without an effect. Names and labels are untrusted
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

  const toggle = (nameKey: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(nameKey)) next.add(nameKey);
      return next;
    });

  const groups = allCategories(custom)
    .map((category) => ({
      category,
      names: pending.filter((name) => name.categoryId === category.id),
    }))
    .filter((group) => group.names.length > 0);

  const confirm = () =>
    onConfirm(
      pending
        .filter((name) => ticked.has(name.nameKey))
        .map((name) => ({ nameKey: name.nameKey, categoryId: name.categoryId })),
    );

  return (
    <Sheet
      title={es.reviewTitle}
      onClose={onClose}
      variant="full"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm">{es.selectedCount(ticked.size, pending.length)}</span>
          <button
            type="button"
            onClick={confirm}
            className="min-h-11 rounded bg-black px-4 font-semibold text-white"
          >
            {es.confirmSelected}
          </button>
        </div>
      }
    >
      <p className="text-sm text-gray-600">{es.reviewHint}</p>
      <div className="mt-3 space-y-4">
        {groups.map(({ category, names }) => (
          <section key={category.id}>
            <h3 data-cat={category.color} className="flex items-center gap-2 text-lg font-semibold">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--cat)" />
              {category.label}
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
                      resolved={{ categoryId: name.categoryId, source: 'suggestion' }}
                      category={categoryById(name.categoryId, custom)}
                      name={name.label}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
