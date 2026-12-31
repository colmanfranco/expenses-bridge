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
