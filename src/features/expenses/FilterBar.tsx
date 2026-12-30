import { type ReactNode, useId } from 'react';
import type { Category } from '../../domain/categories.ts';
import { EMPTY_FILTERS, type Filters } from '../../domain/filter.ts';
import { es } from '../../i18n/es.ts';
import { CloseIcon } from '../../ui/icons.tsx';

// Search and summary of the movements list (EXP-02, UI-SPEC toolbar). Filters are plain state of
// the list, owned by the parent and never persisted (D-07). The search input is controlled and
// updates on every keystroke; nothing here is an effect.
export function FilterBar({
  filters,
  onChange,
  sortControl,
  summary,
}: {
  filters: Filters;
  onChange(filters: Filters): void;
  memberNames: readonly string[];
  months: readonly string[];
  custom: readonly Category[];
  sortControl?: ReactNode;
  summary: string | null;
}) {
  const searchId = useId();
  return (
    <div className="space-y-3">
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          {es.search}
        </label>
        <input
          id={searchId}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder={es.search}
          value={filters.query}
          onChange={(event) => onChange({ ...filters, query: event.target.value })}
          className="min-h-11 w-full rounded border border-gray-500 px-3 pr-11 text-base [&::-webkit-search-cancel-button]:appearance-none"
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
      <div className="flex flex-wrap items-center justify-between gap-2">{sortControl}</div>
      {summary !== null && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-gray-600">
          <span>{summary}</span>
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="min-h-11 font-semibold text-black underline"
          >
            {es.clearFilters}
          </button>
        </p>
      )}
    </div>
  );
}
