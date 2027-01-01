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
  return (
    <InsightsPage
      ledger={ledger}
      token={TOKEN}
      draft={filters}
      applied={filters}
      onDraft={() => {}}
      onApply={() => {}}
      onClear={() => {}}
      onDrill={() => {}}
      today={TODAY}
    />
  );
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

describe('Último mes vs anterior', () => {
  it('shows the signed change of the latest full month over the one before', () => {
    render(
      page(
        inline([
          entry('a', '2026-10-05', '-400.00'),
          entry('b', '2026-11-05', '-500.00'),
          entry('c', '2026-12-02', '-50.00'),
        ]),
      ),
    );
    expect(tile('Último mes vs anterior').getByText('+25 %')).toBeInTheDocument();
    expect(tile('Último mes vs anterior').getByText('noviembre vs octubre')).toBeInTheDocument();
  });

  it('signs a drop and prints a plain zero', () => {
    const { unmount } = render(
      page(inline([entry('a', '2026-10-05', '-400.00'), entry('b', '2026-11-05', '-300.00')])),
    );
    expect(tile('Último mes vs anterior').getByText('-25 %')).toBeInTheDocument();
    unmount();
    render(
      page(inline([entry('a', '2026-10-05', '-400.00'), entry('b', '2026-11-05', '-400.00')])),
    );
    expect(tile('Último mes vs anterior').getByText('0 %')).toBeInTheDocument();
  });

  it('needs two full months: one full month still gives the average and the median', () => {
    render(page(inline([entry('a', '2026-11-05', '-400.00'), entry('b', '2026-12-02', '-50.00')])));
    expect(tile('Último mes vs anterior').getByText('—')).toBeInTheDocument();
    expect(
      tile('Último mes vs anterior').getByText('hacen falta 2 meses completos'),
    ).toBeInTheDocument();
    expect(tile('Promedio mensual').getByText('400,00 €')).toBeInTheDocument();
    expect(tile('Promedio mensual').getByText('1 mes completo')).toBeInTheDocument();
    expect(tile('Mediana mensual').getByText('400,00 €')).toBeInTheDocument();
    expect(tile('Mediana mensual').getByText('de 1 mes completo')).toBeInTheDocument();
  });

  it('says there was no spending the month before', () => {
    render(
      page(inline([entry('a', '2026-09-05', '-400.00'), entry('b', '2026-11-05', '-500.00')])),
    );
    expect(tile('Último mes vs anterior').getByText('—')).toBeInTheDocument();
    expect(
      tile('Último mes vs anterior').getByText('sin gasto el mes anterior'),
    ).toBeInTheDocument();
  });
});

describe('Año anterior', () => {
  it('compares the period with the same months of the year before', () => {
    const ledger = inline([
      entry('a', '2025-09-05', '-100.00'),
      entry('b', '2025-10-05', '-100.00'),
      entry('c', '2026-09-05', '-150.00'),
      entry('d', '2026-10-05', '-150.00'),
    ]);
    render(
      page(ledger, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-09-01', to: '2026-10-31' } }),
    );
    expect(tile('Año anterior').getByText('+50 %')).toBeInTheDocument();
    expect(tile('Año anterior').getByText('vs mismo periodo 2025')).toBeInTheDocument();
  });

  it('names the months when the period spans two years', () => {
    const ledger = inline([
      ...['2024-11', '2024-12', '2025-01', '2025-02'].map((month) =>
        entry(`o-${month}`, `${month}-05`, '-100.00'),
      ),
      ...['2025-11', '2025-12', '2026-01', '2026-02'].map((month) =>
        entry(`n-${month}`, `${month}-05`, '-150.00'),
      ),
    ]);
    render(
      page(ledger, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2025-11-01', to: '2026-02-28' } }),
    );
    expect(tile('Año anterior').getByText('+50 %')).toBeInTheDocument();
    expect(tile('Año anterior').getByText('vs nov 24–feb 25')).toBeInTheDocument();
  });

  it('compares only the months that have a counterpart and says how many', () => {
    const ledger = inline([
      entry('a', '2025-09-05', '-100.00'),
      entry('b', '2025-10-05', '-100.00'),
      entry('c', '2025-11-05', '-100.00'),
      ...['2026-08', '2026-09', '2026-10', '2026-11'].map((month) =>
        entry(`n-${month}`, `${month}-05`, '-150.00'),
      ),
    ]);
    render(
      page(ledger, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-08-01', to: '2026-11-30' } }),
    );
    expect(tile('Año anterior').getByText('+50 %')).toBeInTheDocument();
    expect(
      tile('Año anterior').getByText('vs mismo periodo 2025 · solo 3 meses comparables'),
    ).toBeInTheDocument();
  });

  it('says there is no data from the year before, and the other tiles still show', () => {
    render(
      page(inline([entry('a', '2026-10-05', '-400.00'), entry('b', '2026-11-05', '-500.00')])),
    );
    expect(tile('Año anterior').getByText('—')).toBeInTheDocument();
    expect(tile('Año anterior').getByText('sin datos del año anterior')).toBeInTheDocument();
    expect(tile('Promedio mensual').getByText('450,00 €')).toBeInTheDocument();
  });
});

describe('plain ink deltas (prohibition)', () => {
  it('carries no green, red or arrow on a delta', () => {
    const { container } = render(
      page(inline([entry('a', '2026-10-05', '-400.00'), entry('b', '2026-11-05', '-500.00')])),
    );
    const value = tile('Último mes vs anterior').getByText('+25 %');
    expect(value.className).not.toMatch(/(text|bg)-(green|red|emerald|rose)-/);
    // The chevrons of the Gasto por categoría buttons are not delta arrows.
    expect(container.querySelector('svg:not(.recharts-surface):not(button svg)')).toBeNull();
    expect(value.textContent).not.toMatch(/[↑↓▲▼]/);
  });
});

describe('long figures (held out)', () => {
  const LONG_TOTAL_MINOR = 123456789;

  it('wraps a Total of 1.234.567,89 € inside its tile instead of overflowing it', () => {
    render(page(inline([entry('a', '2026-10-05', `-${(LONG_TOTAL_MINOR / 100).toFixed(2)}`)])));
    const value = tile('Total').getByText('1.234.567,89 €');
    expect(value.className).toContain('wrap-break-word');
    expect(value.className).not.toMatch(/whitespace-nowrap|truncate/);
    const tileElement = value.parentElement;
    expect(tileElement?.className).toContain('min-w-0');
    expect(tileElement?.className).not.toMatch(/whitespace-nowrap|truncate/);
  });
});
