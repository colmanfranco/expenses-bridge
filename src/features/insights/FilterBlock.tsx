import { useId } from 'react';
import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import type { InsightFilters } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { DateRangeFields } from '../../ui/DateRangeFields.tsx';

function hasValue(filters: InsightFilters): boolean {
  return filters.categoryId !== null || filters.period.from !== null || filters.period.to !== null;
}

function sameFilters(a: InsightFilters, b: InsightFilters): boolean {
  return (
    a.categoryId === b.categoryId && a.period.from === b.period.from && a.period.to === b.period.to
  );
}

// The Resumen filter form (INS-04, U1): always visible, edits a draft held by the Shell, and nothing
// on the page changes until Aplicar (button or Enter) copies the draft into the applied filters.
export function FilterBlock({
  draft,
  applied,
  custom,
  onDraft,
  onApply,
  onClear,
}: {
  draft: InsightFilters;
  applied: InsightFilters;
  custom: readonly Category[];
  onDraft(draft: InsightFilters): void;
  onApply(): void;
  onClear(): void;
}) {
  const categoryId = useId();
  const unapplied = !sameFilters(draft, applied);
  return (
    <form
      // min / max only steer the native picker: a reversed range must still reach Aplicar and get its
      // dedicated empty copy, not a browser validation bubble.
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onApply();
      }}
      className="rounded border border-gray-300 bg-gray-50 p-4"
    >
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="sr-only">{es.summaryFiltersLegend}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <DateRangeFields
            value={draft.period}
            onChange={(period) => onDraft({ ...draft, period })}
          />
          <div className="col-span-2 space-y-1 sm:col-span-1">
            <label htmlFor={categoryId} className="block text-sm font-semibold">
              {es.filterCategory}
            </label>
            <select
              id={categoryId}
              value={draft.categoryId ?? ''}
              onChange={(event) => onDraft({ ...draft, categoryId: event.target.value || null })}
              className="min-h-11 w-full rounded border border-gray-500 bg-surface px-3 text-base hover:border-gray-900"
            >
              <option value="">{es.allCategories}</option>
              <option value={UNCATEGORIZED_ID}>{es.uncategorized}</option>
              {allCategories(custom).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        {unapplied && (
          <p role="status" className="text-sm text-gray-600">
            {es.unappliedChanges}
          </p>
        )}
        {(hasValue(draft) || hasValue(applied)) && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 -mx-2 cursor-pointer rounded px-2 text-sm font-semibold underline hover:bg-gray-200 active:bg-gray-300 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.clearFilters}
          </button>
        )}
        <button
          type="submit"
          className="min-h-11 w-full cursor-pointer rounded bg-accent px-4 text-sm font-semibold text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-auto sm:min-w-32"
        >
          {es.applyFilters}
        </button>
      </div>
    </form>
  );
}
