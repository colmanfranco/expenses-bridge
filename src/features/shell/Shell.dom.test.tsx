import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { amountStops } from '../../domain/amount.ts';
import { formatAxisEur, formatEur } from '../../domain/format.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { stubChartSize } from '../../test-utils/chartSize.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { Shell } from './Shell.tsx';

stubChartSize(343, 432);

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
  category: string,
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
});

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Gastos | Resumen tabs (tracer: INS-01, D-03)', () => {
  it('opens on Gastos and draws the year chart on Resumen', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const ledger = inline([
      entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
      entry('a2', '2026-12-02', '-25.50', 'TRANSPORT'),
    ]);
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);

    expect(screen.getByRole('radio', { name: 'Gastos' })).toBeChecked();
    expect(screen.queryByRole('heading', { name: 'Gasto por mes' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    expect(screen.getByRole('heading', { name: 'Gasto por mes' })).toBeInTheDocument();
    // The year chart draws the 12 months of 2026; November has no spending and no bar.
    const chart = screen.getByRole('group', { name: 'Gasto por mes de 2026' });
    expect(chart.querySelectorAll('rect[data-year="2026"]').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    expect(screen.queryByRole('heading', { name: 'Gasto por mes' })).toBeNull();
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('makes no proxy call and no write when Resumen is opened and closed again', async () => {
    const api = installTricountApi({ snapshot });
    renderApp(snapshot);
    await screen.findByRole('radio', { name: 'Gastos' });
    // Let a stale-while-revalidate refetch of the remembered snapshot settle before counting.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const calls = api.upstreamCalls().length;

    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    expect(await screen.findByRole('heading', { name: 'Gasto por mes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(api.upstreamCalls()).toHaveLength(calls);
    expect(api.puts).toHaveLength(0);
  });
});

const drillLedger = inline([
  entry('f1', '2026-10-05', '-40.00', 'FOOD_AND_DRINK'),
  entry('f2', '2026-11-10', '-20.00', 'FOOD_AND_DRINK'),
  entry('g1', '2026-11-12', '-30.00', 'GROCERIES'),
  entry('f3', '2026-12-02', '-10.00', 'FOOD_AND_DRINK'),
]);

const listedNames = () => screen.queryAllByText(/^Gasto [a-z]\d$/).map((node) => node.textContent);

// Gastos -> 'Todos' -> a search that leaves one row, so Gastos has a filter of its own.
function searchInGastos(text: string) {
  fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), {
    target: { value: text },
  });
}

// The Resumen filter button opens the same bottom sheet as Gastos; the draft lives in it (D-03).
function openResumenSheet() {
  fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
  return screen.getByRole('dialog', { name: 'Filtros' });
}

function resumenWithAppliedDesde(from: string) {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
  const dialog = openResumenSheet();
  fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: from } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
}

// Scoped to the category card: the monthly chart's legend has a chip with the same name.
const categoryRow = (label: string) =>
  within(
    screen.getByRole('heading', { name: 'Gasto por categoría' }).closest('section') as HTMLElement,
  ).getByRole('button', { name: new RegExp(`^${label}`) });

describe('drill-down from Gasto por categoría (tracer: INS-09, D-04, D-05)', () => {
  it('opens Gastos Todos filtered to the category and the applied dates, overwriting earlier filters and ignoring a discarded draft', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    searchInGastos('g1');
    resumenWithAppliedDesde('2026-11-01');
    // A draft closed without Aplicar must not leak into the drill-down.
    const dialog = openResumenSheet();
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: '2026-12-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));

    fireEvent.click(categoryRow('Comida y bebida'));

    expect(screen.getByRole('radio', { name: 'Gastos' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    expect(screen.getByLabelText('Categoría')).toHaveValue('FOOD_AND_DRINK');
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('');
    // 2026-10-05 is before the applied Desde and g1 has another category.
    expect(listedNames()).toEqual(['Gasto f3', 'Gasto f2']);
  });

  it('keeps the Gastos view and filters across a tab switch', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    resumenWithAppliedDesde('2026-11-01');
    fireEvent.click(categoryRow('Comida y bebida'));
    expect(listedNames()).toEqual(['Gasto f3', 'Gasto f2']);

    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));

    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    expect(listedNames()).toEqual(['Gasto f3', 'Gasto f2']);
  });

  it('makes no request and no write on a drill-down', async () => {
    const api = installTricountApi({ snapshot });
    renderApp(snapshot);
    await screen.findByRole('radio', { name: 'Gastos' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const calls = api.upstreamCalls().length;

    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    await screen.findByRole('heading', { name: 'Gasto por categoría' });
    fireEvent.click(categoryRow('Compras'));
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(api.upstreamCalls()).toHaveLength(calls);
    expect(api.puts).toHaveLength(0);
  });
});

describe('drill-down carries the applied amount range (D-10)', () => {
  it('opens Gastos with the same range and rows that add up to the tapped category figure', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    const stops = amountStops(1000, 4000);
    const dialog = openResumenSheet();
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: '1' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    const inRange = [4000, 2000, 1000].filter((cents) => cents >= (stops[1] as number));
    const total = inRange.reduce((sum, cents) => sum + cents, 0);
    expect(inRange.length).toBeGreaterThan(0);
    expect(inRange.length).toBeLessThan(3);
    expect(categoryRow('Comida y bebida')).toHaveTextContent(formatEur(total).replace(/\s/g, ' '));

    fireEvent.click(categoryRow('Comida y bebida'));
    expect(screen.getByRole('radio', { name: 'Gastos' })).toBeChecked();

    const gastos = openResumenSheet();
    expect(within(gastos).getByRole('slider', { name: 'Importe mínimo' })).toHaveAttribute(
      'aria-valuetext',
      formatAxisEur(stops[1] as number),
    );
    expect(within(gastos).getByRole('slider', { name: 'Importe máximo' })).toHaveAttribute(
      'aria-valuetext',
      formatAxisEur(stops[stops.length - 1] as number),
    );
    fireEvent.click(within(gastos).getByRole('button', { name: 'Cerrar' }));

    const noun = inRange.length === 1 ? 'movimiento' : 'movimientos';
    // es-ES amounts carry non-breaking spaces, so the text is compared with whitespace collapsed.
    const expected = `${inRange.length} ${noun} · ${formatEur(total)}`.replace(/\s/g, ' ');
    expect(
      screen.getByText((content) => content.replace(/\s/g, ' ') === expected),
    ).toBeInTheDocument();
  });
});

const partsLine = (text: string) => screen.getByText(text);
const summaryOf = (text: string) => {
  const element = partsLine(text).closest('[tabindex="-1"]');
  if (element === null) throw new Error('the summary has no tabindex -1 element');
  return element;
};

function drillFood(range: { from?: string; to?: string }) {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
  const dialog = openResumenSheet();
  if (range.from !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: range.from } });
  }
  if (range.to !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Hasta'), { target: { value: range.to } });
  }
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
  fireEvent.click(categoryRow('Comida y bebida'));
}

describe('Gastos summary after a drill-down (INS-09)', () => {
  it('names the category and the period on one line, then the real count, and takes focus', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    drillFood({ from: '2026-11-01', to: '2026-12-31' });

    const parts = partsLine('Comida y bebida · del 01/11/2026 al 31/12/2026');
    const summary = summaryOf('Comida y bebida · del 01/11/2026 al 31/12/2026');
    expect(summary).toContainElement(parts);
    expect(within(summary as HTMLElement).getByText('2 movimientos · 30,00 €')).toBeInTheDocument();
    expect(
      within(summary as HTMLElement).getByRole('button', { name: 'Limpiar filtros' }),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(summary);
  });

  it('uses «desde» or «hasta» for a single bound', () => {
    const first = render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    drillFood({ from: '2026-11-01' });
    expect(partsLine('Comida y bebida · desde 01/11/2026')).toBeInTheDocument();
    first.unmount();

    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    drillFood({ to: '2026-11-30' });
    expect(partsLine('Comida y bebida · hasta 30/11/2026')).toBeInTheDocument();
  });

  it('adds the search text as a last part', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    drillFood({ from: '2026-11-01' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), {
      target: { value: 'f3' },
    });
    expect(partsLine('Comida y bebida · desde 01/11/2026 · búsqueda «f3»')).toBeInTheDocument();
    expect(screen.getByText('1 movimiento · 10,00 €')).toBeInTheDocument();
  });

  it('shows only the search when it is the only filter, and no parts line without any filter', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    searchInGastos('f1');
    expect(partsLine('búsqueda «f1»')).toBeInTheDocument();
    expect(document.activeElement).not.toBe(summaryOf('búsqueda «f1»'));

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.queryByText(/búsqueda/)).toBeNull();
    expect(screen.queryByText(/movimientos?\s·/)).toBeNull();
  });

  it('clears every Gastos filter with Limpiar filtros', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    drillFood({ from: '2026-11-01' });
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.queryByText(/desde 01\/11\/2026/)).toBeNull();
    expect(screen.queryByText(/movimientos?\s·/)).toBeNull();
    expect(listedNames()).toHaveLength(4);
  });

  it('does not move focus to the summary on a plain tab switch', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    drillFood({ from: '2026-11-01' });
    const summary = summaryOf('Comida y bebida · desde 01/11/2026');
    expect(document.activeElement).toBe(summary);

    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    expect(document.activeElement).not.toBe(summaryOf('Comida y bebida · desde 01/11/2026'));
  });
});
