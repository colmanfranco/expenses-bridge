import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { Shell } from './Shell.tsx';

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
  it('opens on Gastos and draws one bar per month, the empty month included, on Resumen', () => {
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
    // 2026-11 has no spending and still sits on the axis.
    const chart = screen.getByRole('img', {
      name: /^Gasto por mes: 3 meses, de octubre 2026 a diciembre 2026, /,
    });
    expect(chart.querySelectorAll('rect[data-cat]').length).toBeGreaterThan(0);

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

function resumenWithAppliedDesde(from: string) {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: from } });
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
}

const categoryRow = (label: string) =>
  screen.getByRole('button', { name: new RegExp(`^${label}`) });

describe('drill-down from Gasto por categoría (tracer: INS-09, D-04, D-05)', () => {
  it('opens Gastos Todos filtered to the category and the applied dates, overwriting earlier filters and ignoring the draft', () => {
    render(<Shell ledger={drillLedger} token={TOKEN} today={TODAY} />);
    searchInGastos('g1');
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    // An unapplied draft must not leak into the drill-down.
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } });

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
    fireEvent.click(await screen.findByRole('button', { name: /^Compras/ }));
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(api.upstreamCalls()).toHaveLength(calls);
    expect(api.puts).toHaveLength(0);
  });
});
