import { useRef, useState } from 'react';
import { todayIso } from '../../../shared/clock.ts';
import { EMPTY_FILTERS, type Filters } from '../../domain/filter.ts';
import { EMPTY_INSIGHT_FILTERS, type InsightFilters } from '../../domain/insights.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { ExpenseList, type View } from '../expenses/ExpenseList.tsx';
import { InsightsPage } from '../insights/InsightsPage.tsx';

export type Tab = 'gastos' | 'resumen';

// The Gastos | Resumen tab bar (D-03): plain state, never persisted (D-06), no router. Only the
// active panel is mounted, since a hidden Recharts container measures 0px wide. `today` is injected
// by tests; otherwise the clock is read once on mount. The Resumen filters live here so they survive
// a tab switch: `draft` is what the form shows, `applied` is what the page reads (D-05, U1).
export function Shell({ ledger, token, today }: { ledger: Ledger; token: string; today?: string }) {
  const [tab, setTab] = useState<Tab>('gastos');
  const [todayValue] = useState(() => today ?? todayIso());
  const [summary, setSummary] = useState<{ draft: InsightFilters; applied: InsightFilters }>({
    draft: EMPTY_INSIGHT_FILTERS,
    applied: EMPTY_INSIGHT_FILTERS,
  });

  // Gastos keeps its own view and 'Todos' filters for the session (D-05); a drill-down overwrites them.
  const [gastos, setGastos] = useState<{ view: View; filters: Filters }>({
    view: 'month',
    filters: EMPTY_FILTERS,
  });

  // One-shot request, read by the Gastos summary's callback ref: focus follows a drill-down only.
  const focusSummary = useRef(false);

  // A drill-down from Resumen (INS-09, D-04): local state only, no request and no write.
  const drill = (filters: Filters) => {
    focusSummary.current = true;
    setTab('gastos');
    setGastos({ view: 'all', filters });
    window.scrollTo({ top: 0 });
  };

  // The scroll runs in the handler, not in an effect: switching tab is a user action.
  const select = (next: Tab) => {
    focusSummary.current = false;
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-3">
      <SegmentedControl<Tab>
        legend={es.sectionLegend}
        value={tab}
        options={[
          { value: 'gastos', label: es.tabExpenses },
          { value: 'resumen', label: es.tabSummary },
        ]}
        onChange={select}
        className="flex w-full"
      />
      {tab === 'gastos' ? (
        <ExpenseList
          ledger={ledger}
          token={token}
          today={todayValue}
          view={gastos.view}
          onViewChange={(view) => setGastos((current) => ({ ...current, view }))}
          filters={gastos.filters}
          onFiltersChange={(filters) => setGastos((current) => ({ ...current, filters }))}
          focusSummary={focusSummary}
        />
      ) : (
        <InsightsPage
          ledger={ledger}
          token={token}
          draft={summary.draft}
          applied={summary.applied}
          onDraft={(draft) => setSummary((current) => ({ ...current, draft }))}
          onApply={() => setSummary((current) => ({ ...current, applied: current.draft }))}
          onClear={() =>
            setSummary({ draft: EMPTY_INSIGHT_FILTERS, applied: EMPTY_INSIGHT_FILTERS })
          }
          onDrill={drill}
          today={todayValue}
        />
      )}
    </div>
  );
}
