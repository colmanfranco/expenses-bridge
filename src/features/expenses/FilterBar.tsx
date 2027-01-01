import { useId, useState } from 'react';
import type { Category } from '../../domain/categories.ts';
import { activeFilterCount, EMPTY_FILTERS, type Filters } from '../../domain/filter.ts';
import { es } from '../../i18n/es.ts';
import { CloseIcon, SearchIcon } from '../../ui/icons.tsx';
import { FilterButton, FilterSheet, filterParts } from '../filters/FilterSheet.tsx';

// Search row (icon, box, filter icon button with a count badge) and summary of the movements list
// (EXP-02, UI-SPEC toolbar). There is no sort control: the list is always newest first (quick 261231-qjx).
// Filters are plain state of the list, owned by the parent and never persisted (D-07). The search is
// live; the category and period fields live in the filter sheet (D-01), a draft until Aplicar that
// closing the sheet discards (D-03).
export function FilterBar({
  filters,
  onChange,
  custom,
  summary,
  showPeriod = true,
  stops,
  focusSummary,
}: {
  filters: Filters;
  onChange(filters: Filters): void;
  custom: readonly Category[];
  summary: string | null;
  // False inside a single month, where a period filter has nothing to choose.
  showPeriod?: boolean;
  stops: readonly number[];
  // A one-shot request from the Shell after a drill-down: the summary takes keyboard focus once.
  focusSummary?: { current: boolean };
}) {
  const [open, setOpen] = useState(false);
  const count = activeFilterCount(filters);
  // A callback ref, not an effect: focusing a DOM node is the external system, and the node only
  // exists once rendered. It consumes the request, so a later render or tab switch never refocuses.
  const summaryRef = (node: HTMLDivElement | null) => {
    if (node !== null && focusSummary?.current === true) {
      focusSummary.current = false;
      node.focus();
    }
  };
  const query = filters.query.trim();
  const parts = (
    summary !== null
      ? [...filterParts(filters, custom), ...(query !== '' ? [es.searchPart(query)] : [])]
      : []
  ).join(' · ');
  const searchId = useId();
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={searchId} className="sr-only">
            {es.search}
          </label>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-500" />
          <input
            id={searchId}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder={es.search}
            value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
            className="min-h-11 w-full rounded border border-gray-500 px-3 pr-11 pl-9 text-base [&::-webkit-search-cancel-button]:appearance-none"
          />
          {filters.query !== '' && (
            <button
              type="button"
              aria-label={es.clearSearch}
              onClick={() => onChange({ ...filters, query: '' })}
              className="absolute inset-y-0 right-0 flex size-11 items-center justify-center"
            >
              <CloseIcon />
            </button>
          )}
        </div>
        <FilterButton count={count} onClick={() => setOpen(true)} />
      </div>
      {open && (
        <FilterSheet
          values={{
            categoryId: filters.categoryId,
            period: filters.period,
            amount: filters.amount,
          }}
          custom={custom}
          showPeriod={showPeriod}
          stops={stops}
          onApply={(values) => {
            onChange({ ...filters, ...values });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {summary !== null && (
        <div
          tabIndex={-1}
          ref={summaryRef}
          className="rounded text-sm text-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {parts !== '' && <p className="text-gray-900 wrap-break-word">{parts}</p>}
          <p className="flex flex-wrap items-center gap-x-3">
            <span>{summary}</span>
            <button
              type="button"
              onClick={() => onChange(EMPTY_FILTERS)}
              className="min-h-11 -mx-2 cursor-pointer rounded px-2 font-semibold text-accent underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {es.clearFilters}
            </button>
          </p>
        </div>
      )}
    </div>
  );
}
