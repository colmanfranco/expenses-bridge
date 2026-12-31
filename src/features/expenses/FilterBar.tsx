import { type ReactNode, useId, useRef, useState } from 'react';
import { allCategories, type Category, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { activeFilterCount, EMPTY_FILTERS, type Filters } from '../../domain/filter.ts';
import { es } from '../../i18n/es.ts';
import { CloseIcon, FilterIcon, SearchIcon } from '../../ui/icons.tsx';

const SELECT_CLASS = 'min-h-11 w-full rounded border border-gray-500 bg-white px-3 text-base';
// Each date is one bordered box: a small caption on top, the native value below. The focus ring
// sits on the box, so the input drops its own outline.
const DATE_BOX_CLASS =
  'flex min-h-11 min-w-0 flex-col justify-center rounded border border-gray-500 bg-white px-3 py-0.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-black';
const DATE_INPUT_CLASS =
  'min-h-6 w-full min-w-0 border-0 bg-transparent p-0 text-base leading-6 outline-none [&::-webkit-date-and-time-value]:text-left';

// The panel fields (Categoría, Período) are a draft until Aplicar; the search is live and not part of it.
type PanelValues = Pick<Filters, 'categoryId' | 'period'>;

function samePanel(a: PanelValues, b: PanelValues): boolean {
  return (
    a.categoryId === b.categoryId && a.period.from === b.period.from && a.period.to === b.period.to
  );
}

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

// Search row (icon, box, filter icon button with a count badge), filters panel and summary of the movements list (EXP-02,
// UI-SPEC toolbar). There is no sort control: the list is always newest first (quick 261231-qjx).
// Filters are plain state of the list, owned by the parent and never persisted (D-07). The search is
// live; the panel fields are a local draft, seeded when the panel opens, applied by Aplicar and
// discarded when the panel is closed with the toggle (quick 261231-scp).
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
  // null means the panel is closed. `base` is the applied panel values the draft was last written against.
  const [draft, setDraft] = useState<{ base: PanelValues; value: PanelValues } | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const open = draft !== null;
  const count = activeFilterCount(filters);
  const applied: PanelValues = { categoryId: filters.categoryId, period: filters.period };
  // When the applied panel filters change while the panel is open (Limpiar filtros, or a deleted
  // category that now reads as null), the draft restarts from them, so Aplicar cannot bring cleared
  // values back. The search query is not compared, so typing keeps pending panel edits.
  const shown = draft !== null && samePanel(draft.base, applied) ? draft.value : applied;
  // Re-basing on every edit keeps an edit made after an external clear valid.
  function edit(patch: Partial<PanelValues>) {
    setDraft({ base: applied, value: { ...shown, ...patch } });
  }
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
          ref={toggleRef}
          aria-label={es.filtersButton(count)}
          onClick={() => setDraft(open ? null : { base: applied, value: applied })}
          className="relative flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded border border-gray-300 motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          <FilterIcon />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1 text-xs leading-none font-semibold text-white"
            >
              {count}
            </span>
          )}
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
              value={shown.categoryId ?? ''}
              onChange={(event) => edit({ categoryId: event.target.value || null })}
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
                    value={shown.period.from ?? ''}
                    max={shown.period.to ?? undefined}
                    onChange={(event) =>
                      edit({ period: { ...shown.period, from: event.target.value || null } })
                    }
                    className={DATE_INPUT_CLASS}
                  />
                </label>
                <label htmlFor={toId} className={DATE_BOX_CLASS}>
                  <span className="text-xs leading-4 text-gray-600">{es.periodTo}</span>
                  <input
                    id={toId}
                    type="date"
                    value={shown.period.to ?? ''}
                    min={shown.period.from ?? undefined}
                    onChange={(event) =>
                      edit({ period: { ...shown.period, to: event.target.value || null } })
                    }
                    className={DATE_INPUT_CLASS}
                  />
                </label>
              </div>
            </fieldset>
          )}
          <button
            type="button"
            onClick={() => {
              onChange({ ...filters, categoryId: shown.categoryId, period: shown.period });
              setDraft(null);
              toggleRef.current?.focus();
            }}
            className="min-h-11 w-full cursor-pointer rounded bg-black px-4 font-semibold text-white motion-safe:transition-colors hover:bg-gray-800 active:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black sm:col-span-full sm:w-auto sm:justify-self-end"
          >
            {es.applyFilters}
          </button>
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
