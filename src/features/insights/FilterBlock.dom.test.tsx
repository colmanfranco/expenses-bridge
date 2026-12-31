import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { numericDay } from '../../domain/format.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { EMPTY_TAGS } from '../../domain/tags.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { Shell } from '../shell/Shell.tsx';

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

const ledger = inline([
  entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
  entry('a2', '2026-11-10', '-100.00', 'TRANSPORT'),
  entry('a3', '2026-12-02', '-25.50', 'GROCERIES'),
]);

const tile = (label: string) => {
  const element = screen.getByText(label).parentElement;
  if (element === null) throw new Error(`no tile for ${label}`);
  return within(element);
};

const chart = (months: number) =>
  screen.queryByRole('img', { name: new RegExp(`^Gasto por mes: ${months} meses?, `) });

function openSummary() {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
}

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Resumen filters: draft until Aplicar (tracer: INS-04, D-05, U1)', () => {
  it('changes no figure while the draft is edited, and narrows them all on Aplicar', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(chart(3)).not.toBeNull();

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(chart(3)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
    expect(tile('Total').getByText('1 gasto')).toBeInTheDocument();
    expect(chart(2)).not.toBeNull();
    expect(chart(3)).toBeNull();
  });

  it('applies on Enter inside the form', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'TRANSPORT' } });
    const form = screen.getByRole('group', { name: 'Filtros del resumen' }).closest('form');
    if (form === null) throw new Error('no form');
    fireEvent.submit(form);
    expect(tile('Total').getByText('100,00 €')).toBeInTheDocument();
  });

  it('keeps the draft and the applied filters across a tab switch', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-31' } });

    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    openSummary();

    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-12-31');
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
  });

  it('persists no new localStorage key after Aplicar and a tab switch (D-06)', () => {
    const before = Object.keys(localStorage);
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    openSummary();
    expect(Object.keys(localStorage)).toEqual(before);
  });
});

const summaryLine = () => {
  const line = screen.getByText('Mostrando:').parentElement;
  if (line === null) throw new Error('no summary line');
  return line;
};

const applyDraft = (draft: { from?: string; to?: string; category?: string }) => {
  if (draft.from !== undefined) {
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: draft.from } });
  }
  if (draft.to !== undefined) {
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: draft.to } });
  }
  if (draft.category !== undefined) {
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: draft.category } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
};

describe('numericDay', () => {
  it('rearranges the day text as dd/mm/aaaa', () => {
    expect(numericDay('2025-09-01')).toBe('01/09/2025');
  });
});

describe('the «Mostrando:» summary line (INS-04)', () => {
  it('names all the period and all the categories when nothing is applied', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(summaryLine()).toHaveTextContent('Mostrando: todo el periodo · todas las categorías');
    expect(summaryLine()).toHaveClass('text-gray-600');
    expect(summaryLine()).toHaveAttribute('aria-live', 'polite');
  });

  it('names both bounds and the category once applied, in ink color', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    applyDraft({ from: '2026-10-01', to: '2026-12-31', category: 'GROCERIES' });
    expect(summaryLine()).toHaveTextContent('Mostrando: del 01/10/2026 al 31/12/2026 · Compras');
    expect(summaryLine()).toHaveClass('text-gray-900');
  });

  it('names one bound with desde or hasta, and Sin categoría', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    applyDraft({ from: '2026-10-01', category: 'none' });
    expect(summaryLine()).toHaveTextContent('Mostrando: desde 01/10/2026 · Sin categoría');
    fireEvent.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0] as HTMLElement);
    applyDraft({ to: '2026-12-31' });
    expect(summaryLine()).toHaveTextContent('Mostrando: hasta 31/12/2026 · todas las categorías');
  });

  it('never shows draft values', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    expect(summaryLine()).toHaveTextContent('Mostrando: todo el periodo · todas las categorías');
  });
});

describe('«Cambios sin aplicar» and Limpiar filtros (INS-04, U1)', () => {
  it('shows the caption only while the draft differs from the applied filters', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    expect(screen.getByRole('status')).toHaveTextContent('Cambios sin aplicar');
    // Every figure still reflects the applied (empty) filters.
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: '' } });
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers Limpiar filtros only when something is set, and clears draft and applied at once', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();

    // A draft alone is enough.
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    expect(screen.getByLabelText('Desde')).toHaveValue('');
    expect(screen.getByLabelText('Categoría')).toHaveValue('');
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('empty states (INS-04, D-05)', () => {
  it('replaces the stats and cards when the applied filters match nothing, keeping the block and the line', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    applyDraft({ from: '2027-01-01' });
    expect(
      screen.getByRole('heading', { name: 'Nada que mostrar con estos filtros' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Ningún gasto cumple las fechas y la categoría aplicadas/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Total')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Gasto por mes' })).toBeNull();
    expect(screen.getByLabelText('Desde')).toHaveValue('2027-01-01');
    expect(summaryLine()).toHaveTextContent('Mostrando: desde 01/01/2027');

    // The empty block's own button clears both draft and applied.
    const empty = screen.getByRole('heading', { name: 'Nada que mostrar con estos filtros' })
      .parentElement as HTMLElement;
    fireEvent.click(within(empty).getByRole('button', { name: 'Limpiar filtros' }));
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(screen.getByLabelText('Desde')).toHaveValue('');
  });

  it('shows the reversed-dates copy once a Desde after Hasta is applied, never a crash', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    applyDraft({ from: '2026-12-31', to: '2026-10-01' });
    expect(screen.getByText(/^La fecha Desde es posterior a Hasta\./)).toBeInTheDocument();
    expect(screen.queryByText(/^Ningún gasto cumple/)).toBeNull();
  });

  it('never shows an empty state for an unapplied draft', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2027-01-01' } });
    expect(
      screen.queryByRole('heading', { name: 'Nada que mostrar con estos filtros' }),
    ).toBeNull();
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
  });
});

describe('a category deleted while it is selected (T-03-07)', () => {
  const PLANTAS = { id: 'cus:plantas', label: 'Plantas', color: 'teal' } as const;

  it('reads as all categories in the select and the line, and filters nothing', () => {
    act(() => {
      useTagsStore.setState({
        byToken: { [TOKEN]: { ...EMPTY_TAGS, customCategories: [PLANTAS] } },
      });
    });
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    applyDraft({ category: PLANTAS.id });
    expect(screen.getByLabelText('Categoría')).toHaveValue(PLANTAS.id);
    expect(summaryLine()).toHaveTextContent('Plantas');

    act(() => {
      useTagsStore.setState({ byToken: {} });
    });

    expect(screen.getByLabelText('Categoría')).toHaveValue('');
    expect(summaryLine()).toHaveTextContent('Mostrando: todo el periodo · todas las categorías');
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('a data refresh while drafting (INS-01 concurrency)', () => {
  it('keeps the draft, the caption and the applied filters, and recomputes with the applied ones', () => {
    const { rerender } = render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    applyDraft({ category: 'GROCERIES' });
    expect(tile('Total').getByText('65,50 €')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });

    const larger = inline([
      entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
      entry('a2', '2026-11-10', '-100.00', 'TRANSPORT'),
      entry('a3', '2026-12-02', '-25.50', 'GROCERIES'),
      entry('a4', '2026-12-03', '-10.00', 'GROCERIES'),
      entry('a5', '2026-12-04', '-90.00', 'TRANSPORT'),
    ]);
    rerender(<Shell ledger={larger} token={TOKEN} today={TODAY} />);

    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(screen.getByRole('status')).toHaveTextContent('Cambios sin aplicar');
    expect(summaryLine()).toHaveTextContent('Mostrando: todo el periodo · Compras');
    expect(tile('Total').getByText('75,50 €')).toBeInTheDocument();
  });
});
