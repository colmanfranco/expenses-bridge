import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import type { InsightFilters } from '../../domain/insights.ts';
import { EMPTY_INSIGHT_FILTERS } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { InsightsPage } from './InsightsPage.tsx';

const TOKEN = 'tSYNTH12345';
const TODAY = '2026-12-15';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

const entry = (
  id: string,
  date: string,
  value: string,
  category = 'GROCERIES',
  overrides: Partial<Snapshot['entries'][number]> = {},
): Snapshot['entries'][number] => ({
  id,
  date: `${date} 10:00:00.000000`,
  description: `Gasto ${id}`,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid: 'mem-a',
  category,
  categoryCustom: '',
  ...overrides,
});

function page(ledger: Ledger, filters: InsightFilters = EMPTY_INSIGHT_FILTERS) {
  return <InsightsPage ledger={ledger} token={TOKEN} filters={filters} today={TODAY} />;
}

// The tile that carries a label: its value and sub-line are read from the same element.
const tile = (label: string) => {
  const element = screen.getByText(label).parentElement;
  if (element === null) throw new Error(`no tile for ${label}`);
  return within(element);
};

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Total, Promedio mensual and Mediana mensual', () => {
  const ledger = inline([
    entry('a', '2026-09-05', '-100.00'),
    entry('b', '2026-10-05', '-200.00'),
    entry('c', '2026-11-05', '-400.00'),
    entry('d', '2026-12-02', '-50.00'),
  ]);

  it('averages and takes the median over the full months, leaving the running month out', () => {
    render(page(ledger));
    // The Total includes the running month.
    expect(tile('Total').getByText('750,00 €')).toBeInTheDocument();
    expect(tile('Total').getByText('4 gastos')).toBeInTheDocument();
    expect(tile('Promedio mensual').getByText('233,33 €')).toBeInTheDocument();
    expect(tile('Promedio mensual').getByText('3 meses completos')).toBeInTheDocument();
    expect(tile('Mediana mensual').getByText('200,00 €')).toBeInTheDocument();
    expect(tile('Mediana mensual').getByText('de 3 meses completos')).toBeInTheDocument();
  });

  it('shows a dash and the reason when no month is full, while the Total still shows', () => {
    render(page(inline([entry('d', '2026-12-02', '-50.00')])));
    expect(tile('Total').getByText('50,00 €')).toBeInTheDocument();
    for (const label of ['Promedio mensual', 'Mediana mensual']) {
      expect(tile(label).getByText('—')).toBeInTheDocument();
      expect(tile(label).getByText('aún no hay un mes completo')).toBeInTheDocument();
    }
  });
});
