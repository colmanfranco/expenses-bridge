import { type FormEvent, useId, useState } from 'react';
import {
  allCategories,
  type Category,
  categoryById,
  UNCATEGORIZED_ID,
} from '../../domain/categories.ts';
import type { Filters } from '../../domain/filter.ts';
import { formatWholeEuros, numericDay } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { AmountRangeField } from '../../ui/AmountRangeField.tsx';
import { DateRangeFields } from '../../ui/DateRangeFields.tsx';
import { FilterIcon } from '../../ui/icons.tsx';
import { Sheet } from '../../ui/Sheet.tsx';

const SELECT_CLASS =
  'min-h-11 w-full rounded border border-gray-500 bg-surface px-3 text-base hover:border-gray-900';

// The fields the sheet edits as a draft until Aplicar; the Gastos search is live and not part of it.
export type SheetValues = Pick<Filters, 'categoryId' | 'period' | 'amount'>;

// What the applied sheet filters are, in words: category, period, then amount. Empty when none is set. The
// caller adds its own parts (the Gastos search) after these.
export function filterParts(values: SheetValues, custom: readonly Category[]): string[] {
  const parts: string[] = [];
  if (values.categoryId !== null) {
    parts.push(
      values.categoryId === UNCATEGORIZED_ID
        ? es.uncategorized
        : (categoryById(values.categoryId, custom)?.label ?? es.uncategorized),
    );
  }
  const { from, to } = values.period;
  if (from !== null && to !== null) parts.push(es.periodBetween(numericDay(from), numericDay(to)));
  else if (from !== null) parts.push(es.periodSince(numericDay(from)));
  else if (to !== null) parts.push(es.periodUntil(numericDay(to)));
  const { min, max } = values.amount;
  if (min !== null && max !== null) {
    parts.push(es.amountBetween(formatWholeEuros(min), formatWholeEuros(max)));
  } else if (min !== null) parts.push(es.amountSince(formatWholeEuros(min)));
  else if (max !== null) parts.push(es.amountUntil(formatWholeEuros(max)));
  return parts;
}

// The icon-only button that opens the filter sheet, with a decorative count badge. The sheet is
// modal, so the button carries no expanded / controls state.
export function FilterButton({ count, onClick }: { count: number; onClick(): void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={es.filtersButton(count)}
      onClick={onClick}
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
  );
}

// The bottom sheet both tabs share (D-01). The parent renders it only while it is open, so the draft
// is state seeded once at mount and closing the sheet throws it away (D-03); nothing changes until
// Aplicar calls onApply.
export function FilterSheet({
  values,
  custom,
  showPeriod,
  stops,
  onApply,
  onClose,
}: {
  values: SheetValues;
  custom: readonly Category[];
  showPeriod: boolean;
  // The amount ladder of the whole loaded tricount (D-07), the same in every sheet.
  stops: readonly number[];
  onApply(values: SheetValues): void;
  onClose(): void;
}) {
  const [draft, setDraft] = useState<SheetValues>(values);
  const formId = useId();
  const categoryId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(draft);
  }

  return (
    <Sheet
      title={es.filtersTitle}
      variant="bottom"
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          className="min-h-11 w-full cursor-pointer rounded bg-accent px-4 text-sm font-semibold text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {es.applyFilters}
        </button>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor={categoryId} className="sr-only">
            {es.filterCategory}
          </label>
          <select
            id={categoryId}
            value={draft.categoryId ?? ''}
            onChange={(event) =>
              setDraft((current) => ({ ...current, categoryId: event.target.value || null }))
            }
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
        </div>
        {showPeriod && (
          <div className="grid grid-cols-2 gap-2">
            <DateRangeFields
              value={draft.period}
              onChange={(period) => setDraft((current) => ({ ...current, period }))}
            />
          </div>
        )}
        <AmountRangeField
          stops={stops}
          value={draft.amount}
          onChange={(amount) => setDraft((current) => ({ ...current, amount }))}
        />
      </form>
    </Sheet>
  );
}
