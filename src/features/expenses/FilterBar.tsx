import { type ReactNode, useId, useState } from 'react';
import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { activeFilterCount, EMPTY_FILTERS, type Filters } from '../../domain/filter.ts';
import { es } from '../../i18n/es.ts';
import { CloseIcon, SearchIcon } from '../../ui/icons.tsx';

const SELECT_CLASS = 'min-h-11 w-full rounded border border-gray-500 bg-white px-3 text-base';
// Each date is one bordered box: a small caption on top, the native value below. The focus ring
// sits on the box, so the input drops its own outline.
const DATE_BOX_CLASS =
  'flex min-h-11 min-w-0 flex-col justify-center rounded border border-gray-500 bg-white px-3 py-0.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-black';
const DATE_INPUT_CLASS =
  'min-h-6 w-full min-w-0 border-0 bg-transparent p-0 text-base leading-6 outline-none [&::-webkit-date-and-time-value]:text-left';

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

// Search row (icon, box, Filtros button), filters panel and summary of the movements list (EXP-02,
// UI-SPEC toolbar). There is no sort control: the list is always newest first (quick 261231-qjx).
// Filters are plain state of the list, owned by the parent and never persisted (D-07). Inputs are
// controlled and update on every change; the only local state is whether the panel is open.
export function FilterBar({
  filters,
  onChange,
  custom,
  summary,
  showPeriod = true,
}: {
  filters: Filters;
  onChange(filters: Filters): void;
  custom: readonly Category[];
  summary: string | null;
  // False inside a single month, where a period filter has nothing to choose.
  showPeriod?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const panelId = useId();
  const categoryId = useId();
  const fromId = useId();
  const toId = useId();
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
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          className="min-h-11 shrink-0 cursor-pointer rounded border border-gray-300 px-3 text-sm font-semibold motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          {es.filtersButton(activeFilterCount(filters))}
        </button>
      </div>
      {open && (
        <div
          id={panelId}
          className={`grid gap-4 rounded border border-gray-300 bg-gray-50 p-4 ${showPeriod ? 'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'sm:grid-cols-2'}`}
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
          {showPeriod && (
            <fieldset className="min-w-0 space-y-1 border-0 p-0">
              <legend className="block text-sm font-medium">{es.filterPeriod}</legend>
              <div className="grid grid-cols-2 gap-2">
                <label htmlFor={fromId} className={DATE_BOX_CLASS}>
                  <span className="text-xs leading-4 text-gray-600">{es.periodFrom}</span>
                  <input
                    id={fromId}
                    type="date"
                    value={filters.period.from ?? ''}
                    max={filters.period.to ?? undefined}
                    onChange={(event) =>
                      onChange({
                        ...filters,
                        period: { ...filters.period, from: event.target.value || null },
                      })
                    }
                    className={DATE_INPUT_CLASS}
                  />
                </label>
                <label htmlFor={toId} className={DATE_BOX_CLASS}>
                  <span className="text-xs leading-4 text-gray-600">{es.periodTo}</span>
                  <input
                    id={toId}
                    type="date"
                    value={filters.period.to ?? ''}
                    min={filters.period.from ?? undefined}
                    onChange={(event) =>
                      onChange({
                        ...filters,
                        period: { ...filters.period, to: event.target.value || null },
                      })
                    }
                    className={DATE_INPUT_CLASS}
                  />
                </label>
              </div>
            </fieldset>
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
