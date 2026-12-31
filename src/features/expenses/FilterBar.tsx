import { type ReactNode, useId, useRef, useState } from 'react';
import {
  allCategories,
  type Category,
  categoryById,
  UNCATEGORIZED_ID,
} from '../../domain/categories.ts';
import { activeFilterCount, EMPTY_FILTERS, type Filters } from '../../domain/filter.ts';
import { numericDay } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { DateRangeFields } from '../../ui/DateRangeFields.tsx';
import { CloseIcon, FilterIcon, SearchIcon } from '../../ui/icons.tsx';

const SELECT_CLASS =
  'min-h-11 w-full rounded border border-gray-500 bg-surface px-3 text-base hover:border-gray-900';

// The panel fields (Categoría, Período) are a draft until Aplicar; the search is live and not part of it.
type PanelValues = Pick<Filters, 'categoryId' | 'period'>;

function samePanel(a: PanelValues, b: PanelValues): boolean {
  return (
    a.categoryId === b.categoryId && a.period.from === b.period.from && a.period.to === b.period.to
  );
}

// What the applied filters are, in words: category, period, search. Empty when none is set.
function filterParts(filters: Filters, custom: readonly Category[]): string {
  const parts: string[] = [];
  if (filters.categoryId !== null) {
    parts.push(
      filters.categoryId === UNCATEGORIZED_ID
        ? es.uncategorized
        : (categoryById(filters.categoryId, custom)?.label ?? es.uncategorized),
    );
  }
  const { from, to } = filters.period;
  if (from !== null && to !== null) parts.push(es.periodBetween(numericDay(from), numericDay(to)));
  else if (from !== null) parts.push(es.periodSince(numericDay(from)));
  else if (to !== null) parts.push(es.periodUntil(numericDay(to)));
  if (filters.query.trim() !== '') parts.push(es.searchPart(filters.query.trim()));
  return parts.join(' · ');
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold">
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
  focusSummary,
}: {
  filters: Filters;
  onChange(filters: Filters): void;
  custom: readonly Category[];
  summary: string | null;
  // False inside a single month, where a period filter has nothing to choose.
  showPeriod?: boolean;
  // A one-shot request from the Shell after a drill-down: the summary takes keyboard focus once.
  focusSummary?: { current: boolean };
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
  // A callback ref, not an effect: focusing a DOM node is the external system, and the node only
  // exists once rendered. It consumes the request, so a later render or tab switch never refocuses.
  const summaryRef = (node: HTMLDivElement | null) => {
    if (node !== null && focusSummary?.current === true) {
      focusSummary.current = false;
      node.focus();
    }
  };
  const parts = summary !== null ? filterParts(filters, custom) : '';
  const searchId = useId();
  const panelId = useId();
  const categoryId = useId();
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
          className="relative flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded border border-gray-300 motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <FilterIcon />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-sm leading-none font-semibold text-on-accent"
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
              <legend className="block text-sm font-semibold">{es.filterPeriod}</legend>
              <div className="grid grid-cols-2 gap-2">
                <DateRangeFields value={shown.period} onChange={(period) => edit({ period })} />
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
            className="min-h-11 w-full cursor-pointer rounded bg-accent px-4 text-sm font-semibold text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:col-span-full sm:w-auto sm:justify-self-end"
          >
            {es.applyFilters}
          </button>
        </div>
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
