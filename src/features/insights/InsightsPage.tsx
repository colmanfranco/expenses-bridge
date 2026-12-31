import { useMemo } from 'react';
import {
  buildMonths,
  categoryTotals,
  countedRows,
  type InsightFilters,
} from '../../domain/insights.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { useCategorized } from '../shell/useCategorized.ts';
import { MonthlyCard } from './MonthlyCard.tsx';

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
  const order = useMemo(() => categoryTotals(counted), [counted]);

  return (
    <div className="space-y-4">
      <MonthlyCard months={months} order={order} custom={custom} />
    </div>
  );
}
