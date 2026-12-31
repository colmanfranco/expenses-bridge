import { useId, useMemo, useState } from 'react';
import { allCategories, categoryById } from '../../domain/categories.ts';
import type { CategorizedRow } from '../../domain/categorize.ts';
import { normalize } from '../../domain/normalize.ts';
import { planPush } from '../../domain/pushPlan.ts';
import type { TagsData } from '../../domain/tags.ts';
import { categorizeWithDerived, toTricount } from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCategoryWrites } from '../writes/CategoryWrites.tsx';
import { CategoryPill } from './CategoryPill.tsx';

// The one-time push of the tags kept on this device (D-06): a banner with a count, a preview that
// lists the count per category, and a confirmation that writes through the bulk runner (D-17). The
// local rules and exceptions are deleted only after a run with no failure and no stop, so a partial
// push keeps them and running it again plans from fresh Tricount data. Category labels are untrusted
// text for a custom category: React text nodes only.
export function PushPreview({
  token,
  rows,
  tags,
}: {
  token: string;
  rows: readonly CategorizedRow[];
  tags: TagsData;
}) {
  const [open, setOpen] = useState(false);
  const { startBulk } = useCategoryWrites();
  const clearLegacyTags = useTagsStore((s) => s.clearLegacyTags);
  const headingId = useId();
  const planned = useMemo(() => planPush(rows, tags), [rows, tags]);

  // Catalog order, so the preview reads like the category sheet.
  const lines = allCategories(tags.customCategories)
    .map((category) => ({
      category,
      count: planned.filter((item) => item.categoryId === category.id).length,
    }))
    .filter((line) => line.count > 0);

  const confirm = () => {
    setOpen(false);
    if (planned.length === 0) {
      clearLegacyTags(token);
      return;
    }
    startBulk({
      title: es.pushTitle,
      // A run starts from the snapshot it is given, so 'Reintentar' writes only what is still missing.
      // The snapshot is categorized with the custom categories its own text yields, so text the
      // partner typed in Tricount counts as a stored category and is never overwritten (D-06, D-11).
      plan: (snapshot) =>
        planPush(categorizeWithDerived(normalize(snapshot).rows, tags.customCategories), tags).map(
          (item) => ({
            entryId: item.entryId,
            ...toTricount(
              item.categoryId,
              categoryById(item.categoryId, tags.customCategories)?.label ?? '',
            ),
          }),
        ),
      onDone: (result) => {
        if (result.failed.length === 0 && result.stoppedBy === null) clearLegacyTags(token);
      },
    });
  };

  return (
    <>
      <section
        aria-labelledby={headingId}
        className="flex flex-wrap items-center justify-between gap-3 rounded border border-gray-300 bg-gray-50 p-3 text-sm"
      >
        <div>
          <p id={headingId} className="font-semibold">
            {es.pushBanner}
          </p>
          <p>{es.pushCount(planned.length)}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 cursor-pointer rounded border border-gray-400 px-4 font-semibold motion-safe:transition-colors hover:bg-gray-200 active:bg-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {es.pushReview}
        </button>
      </section>
      {open && (
        <Sheet
          title={es.pushTitle}
          variant="dialog"
          onClose={() => setOpen(false)}
          footer={
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-11 cursor-pointer rounded border border-gray-400 px-4 font-semibold motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {es.pushLater}
              </button>
              <button
                type="button"
                onClick={confirm}
                className="min-h-11 cursor-pointer rounded bg-accent px-4 font-semibold text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {es.pushConfirm}
              </button>
            </div>
          }
        >
          {planned.length === 0 ? (
            <p>{es.pushNothing}</p>
          ) : (
            <div className="space-y-3">
              <ul className="space-y-2">
                {lines.map(({ category, count }) => (
                  <li key={category.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      {/* A plain solid pill: only 'tricount' (lock) and 'suggestion' (dashed) change the look. */}
                      <CategoryPill
                        resolved={{ categoryId: category.id, source: 'none' }}
                        category={category}
                        name={category.label}
                      />
                    </span>
                    <span className="font-semibold">{count}</span>
                  </li>
                ))}
              </ul>
              <p>{es.pushCount(planned.length)}</p>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
