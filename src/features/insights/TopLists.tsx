import { type ReactNode, useState } from 'react';
import { type Category, categoryById } from '../../domain/categories.ts';
import type { CategorizedRow } from '../../domain/categorize.ts';
import { dayLabel, formatEur, monthLabel } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { ChevronRightIcon } from '../../ui/icons.tsx';
import { CategoryPill } from '../expenses/CategoryPill.tsx';

const COLLAPSED_ROWS = 5;

type TopRow = { key: string; onPick(): void; children: ReactNode };

// A top list card (D-11): the first five rows, 'Ver más' up to ten, then 'Ver menos'. With five rows
// or fewer there is no button. Every row is a full-width drill button; the caller supplies its lines.
// The rows arrive already capped at ten.
function TopList({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: readonly TopRow[];
  empty?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? rows : rows.slice(0, COLLAPSED_ROWS);
  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <h2 className="text-lg leading-tight font-semibold">{title}</h2>
      {rows.length === 0 && empty !== undefined ? (
        <p className="mt-2 text-sm text-gray-600">{empty}</p>
      ) : (
        <ul className="mt-2">
          {shown.map(({ key, onPick, children }) => (
            <li key={key}>
              <button
                type="button"
                onClick={onPick}
                className="-mx-2 flex min-h-11 w-full cursor-pointer flex-col gap-0.5 rounded px-2 py-2 text-left motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {children}
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > COLLAPSED_ROWS && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-1 min-h-11 -mx-2 cursor-pointer rounded px-2 text-sm font-semibold underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {expanded ? es.showLess : es.showMore}
        </button>
      )}
    </section>
  );
}

// Line 1 of a row: the label truncates on one line, the figure never shrinks (no horizontal scroll at
// 360px), then the chevron.
function PrimaryLine({ label, figure }: { label: string; figure: string }) {
  return (
    <span className="flex w-full items-center gap-3">
      <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      <span className="shrink-0 tabular-nums">{figure}</span>
      <ChevronRightIcon />
    </span>
  );
}

// Gastos más grandes: the biggest expenses of the applied filters. Names, payer names and category
// labels are text nodes; the pill is read-only (a span), so the whole row is the one button.
export function BiggestCard({
  rows,
  custom,
  onPick,
}: {
  rows: readonly CategorizedRow[];
  custom: readonly Category[];
  onPick(name: string): void;
}) {
  return (
    <TopList
      title={es.biggestTitle}
      rows={rows.map((row) => ({
        key: row.id,
        onPick: () => onPick(row.name),
        children: (
          <>
            <PrimaryLine label={row.name} figure={formatEur(row.amountMinor)} />
            <span className="flex w-full items-center justify-between gap-3">
              <span className="min-w-0 truncate text-sm text-gray-600">
                {`${dayLabel(row.date)} · ${es.paidBy(row.payerName)}`}
              </span>
              <span className="max-w-[60%] shrink-0">
                <CategoryPill
                  resolved={row}
                  category={categoryById(row.categoryId, custom)}
                  name={row.name}
                />
              </span>
            </span>
          </>
        ),
      }))}
    />
  );
}

// Meses con más gasto: the full months of the applied range, largest first, each with its gap from the
// monthly average. With no full month the card says so instead of listing rows.
export function TopMonthsCard({
  items,
  onPick,
}: {
  items: readonly { month: string; totalMinor: number; gapMinor: number }[];
  onPick(month: string): void;
}) {
  return (
    <TopList
      title={es.topMonthsTitle}
      empty={es.noFullMonthInRange}
      rows={items.map(({ month, totalMinor, gapMinor }) => ({
        key: month,
        onPick: () => onPick(month),
        children: (
          <>
            <span className="flex w-full items-center gap-3">
              <span className="min-w-0 flex-1 truncate font-semibold capitalize">
                {monthLabel(month)}
              </span>
              <span className="shrink-0 tabular-nums">{formatEur(totalMinor)}</span>
              <ChevronRightIcon />
            </span>
            <span className="truncate text-sm text-gray-600">
              {gapMinor > 0
                ? es.aboveAverage(formatEur(gapMinor))
                : gapMinor < 0
                  ? es.belowAverage(formatEur(-gapMinor))
                  : es.equalAverage}
            </span>
          </>
        ),
      }))}
    />
  );
}

// Nombres con más gasto: names grouped by their normalized form, labelled with the common spelling.
export function TopNamesCard({
  items,
  onPick,
}: {
  items: readonly { nameKey: string; label: string; count: number; totalMinor: number }[];
  onPick(label: string): void;
}) {
  return (
    <TopList
      title={es.topNamesTitle}
      rows={items.map(({ nameKey, label, count, totalMinor }) => ({
        key: nameKey,
        onPick: () => onPick(label),
        children: (
          <>
            <span className="flex w-full items-center gap-3">
              <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
              <ChevronRightIcon />
            </span>
            <span className="truncate text-sm text-gray-600 tabular-nums">
              {es.timesTotal(count, formatEur(totalMinor))}
            </span>
          </>
        ),
      }))}
    />
  );
}
