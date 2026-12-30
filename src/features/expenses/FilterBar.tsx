import { type ReactNode, useId, useState } from 'react';
import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import {
  activeFilterCount,
  EMPTY_FILTERS,
  type Filters,
  type Period,
} from '../../domain/filter.ts';
import { monthLabel } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { CloseIcon } from '../../ui/icons.tsx';

const SELECT_CLASS = 'min-h-11 w-full rounded border border-gray-500 bg-white px-3 text-base';

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

// Search, sort control, filters panel and summary of the movements list (EXP-02, UI-SPEC toolbar).
// Filters are plain state of the list, owned by the parent and never persisted (D-07). Inputs are
// controlled and update on every change; the only local state is whether the panel is open.
export function FilterBar({
  filters,
  onChange,
  memberNames,
  months,
  custom,
  sortControl,
  summary,
  showPeriod = true,
}: {
  filters: Filters;
  onChange(filters: Filters): void;
  memberNames: readonly string[];
  months: readonly string[];
  custom: readonly Category[];
  sortControl?: ReactNode;
  summary: string | null;
  // False inside a single month, where a period filter has nothing to choose.
  showPeriod?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const panelId = useId();
  const categoryId = useId();
  const payerId = useId();
  const periodId = useId();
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        {sortControl}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          className="min-h-11 rounded border border-gray-300 px-3 text-sm font-semibold"
        >
          {es.filtersButton(activeFilterCount(filters))}
        </button>
      </div>
      {open && (
        <div
          id={panelId}
          className={`grid gap-4 rounded border border-gray-300 bg-gray-50 p-4 ${showPeriod ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}
        >
          <Field id={categoryId} label={es.filterCategory}>
            <select
              id={categoryId}
              value={filters.categoryId ?? ''}
              onChange={(event) => onChange({ ...filters, categoryId: event.target.value || null })}
              className={SELECT_CLASS}
            >
              <option value="">{es.allCategories}</option>
              <option value={UNCATEGORIZED_ID}>{es.uncategorized}</option>
              {allCategories(custom).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id={payerId} label={es.filterPayer}>
            <select
              id={payerId}
              value={filters.payerName ?? ''}
              onChange={(event) => onChange({ ...filters, payerName: event.target.value || null })}
              className={SELECT_CLASS}
            >
              <option value="">{es.allPayers}</option>
              {memberNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          {showPeriod && (
            <Field id={periodId} label={es.filterPeriod}>
              <select
                id={periodId}
                value={filters.period}
                onChange={(event) => onChange({ ...filters, period: event.target.value as Period })}
                className={SELECT_CLASS}
              >
                <option value="all">{es.periodAll}</option>
                <option value="this-month">{es.periodThisMonth}</option>
                <option value="last-3-months">{es.periodLast3}</option>
                <option value="this-year">{es.periodThisYear}</option>
                {months.map((month) => (
                  <option key={month} value={`month:${month}`}>
                    {monthLabel(month)}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      )}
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
