import { useMemo } from 'react';
import { summarize } from '../../domain/filter.ts';
import {
  buildMonths,
  categoryTotals,
  countedRows,
  EMPTY_INSIGHT_FILTERS,
  type InsightFilters,
  monthOverMonth,
  monthStats,
  yearOverYear,
} from '../../domain/insights.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useCategorized } from '../shell/useCategorized.ts';
import { MonthlyCard } from './MonthlyCard.tsx';
import { StatsRow } from './StatsRow.tsx';

// The Resumen page. It mounts only with a loaded ledger and makes no request of its own (it only
// reads the rows); every figure is derived from the one counted row set (D-08).
export function InsightsPage({
  ledger,
  token,
  filters,
  today,
}: {
  ledger: Ledger;
  token: string;
  filters: InsightFilters;
  today: string;
}) {
  const { custom, rows } = useCategorized(ledger, token);
  const months = useMemo(() => buildMonths(rows, filters, today), [rows, filters, today]);
  const counted = useMemo(() => countedRows(rows, filters), [rows, filters]);
  const stats = useMemo(() => monthStats(months), [months]);
  const mom = useMemo(() => monthOverMonth(months), [months]);
  const yoy = useMemo(() => yearOverYear(rows, filters, months), [rows, filters, months]);
  const shown = useMemo(() => summarize(counted), [counted]);
  const order = useMemo(() => categoryTotals(counted), [counted]);
  // No counted spending in the whole tricount: there is nothing to chart (the months over the empty
  // filters would be []).
  const hasSpending = useMemo(() => countedRows(rows, EMPTY_INSIGHT_FILTERS).length > 0, [rows]);

  if (!hasSpending) return <p className="text-gray-600">{es.nothingToSummarize}</p>;

  return (
    <div className="space-y-4">
      <StatsRow
        totalMinor={shown.totalMinor}
        count={shown.count}
        stats={stats}
        mom={mom}
        yoy={yoy}
      />
      <MonthlyCard months={months} order={order} custom={custom} />
    </div>
  );
}
