import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { amountStops } from '../../domain/amount.ts';
import { formatWholeEuros } from '../../domain/format.ts';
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
  payerUuid = 'mem-a',
): Snapshot['entries'][number] => ({
  id,
  date: `${date} 10:00:00.000000`,
  description: `Gasto ${id}`,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid,
  category,
  categoryCustom: '',
});

const ledger = inline([
  entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
  entry('a2', '2026-11-10', '-100.00', 'TRANSPORT', 'mem-b'),
  entry('a3', '2026-12-02', '-25.50', 'GROCERIES'),
]);

// The slider ladder of that ledger: 25 € .. 100 €.
const stops = amountStops(2550, 10000);

const tile = (label: string) => {
  const element = screen.getByText(label).parentElement;
  if (element === null) throw new Error(`no tile for ${label}`);
  return within(element);
};

const payerCard = () => {
  const section = screen.getByRole('heading', { name: 'Pagado por' }).closest('section');
  if (section === null) throw new Error('no payer card');
  return within(section);
};

function openSummary() {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
}

function openSheet() {
  fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
  return screen.getByRole('dialog', { name: 'Filtros' });
}

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Resumen filter button and sheet (tracer: INS-04, D-01, D-03, D-05, D-06)', () => {
  it('shows the Total tile with a Filtros button beside it and no form until it is pressed', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Desde')).toBeNull();

    openSheet();
    expect(screen.getByLabelText('Desde')).toBeInTheDocument();
  });

  it('changes no figure while the sheet is edited, and narrows them all on Aplicar', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'GROCERIES' },
    });
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
    expect(tile('Total').getByText('1 gasto')).toBeInTheDocument();
    expect(payerCard().getByText(/25,50 €/)).toBeInTheDocument();
    expect(payerCard().queryByText(/Persona B/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros (2)' })).toBeInTheDocument();
  });

  it('filters every figure by the amount range (D-06)', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const dialog = openSheet();
    // The first stop above 40 €: only the 100 € expense is in range.
    const index = stops.findIndex((stop) => stop > 4000);
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: String(index) },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    expect(tile('Total').getByText('100,00 €')).toBeInTheDocument();
    expect(tile('Total').getByText('1 gasto')).toBeInTheDocument();
    expect(payerCard().getByText(/Persona B/)).toBeInTheDocument();
    expect(payerCard().queryByText(/Persona A/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
  });

  it('throws the draft away on Cerrar and reopens on the applied values (D-03)', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    let dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'GROCERIES' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'TRANSPORT' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tile('Total').getByText('65,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    dialog = openSheet();
    expect(within(dialog).getByLabelText('Categoría')).toHaveValue('GROCERIES');
  });
});

function apply(values: { category?: string; from?: string; to?: string; minIndex?: number }) {
  const dialog = openSheet();
  if (values.category !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: values.category },
    });
  }
  if (values.from !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: values.from } });
  }
  if (values.to !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Hasta'), { target: { value: values.to } });
  }
  if (values.minIndex !== undefined) {
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: String(values.minIndex) },
    });
  }
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
}

const summaryBlock = () => {
  // The empty state has a Limpiar filtros button of its own; the line's is the first in the page.
  const line = screen
    .getAllByRole('button', { name: 'Limpiar filtros' })[0]
    ?.closest('[aria-live]');
  if (line === null || line === undefined) throw new Error('no summary line');
  return line;
};

describe('the applied-filters line (D-04, INS-04)', () => {
  it('shows no line and no Limpiar filtros while nothing is applied', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
    expect(screen.queryByText('Mostrando:')).toBeNull();
    expect(screen.queryByText('Cambios sin aplicar')).toBeNull();
  });

  it('mounts the live region before any filter, so the first one is announced (IN-02)', () => {
    const { container } = render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const before = [...container.querySelectorAll('[aria-live="polite"]')];
    expect(before.some((region) => region.childNodes.length === 0)).toBe(true);
    apply({ category: 'GROCERIES' });
    expect(before).toContain(summaryBlock());
  });

  it('reads category, period and amount joined by · and Limpiar filtros resets every figure', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const minStop = stops[1] as number;
    apply({ category: 'GROCERIES', from: '2026-10-01', to: '2026-12-31', minIndex: 1 });
    expect(screen.getByRole('button', { name: 'Filtros (3)' })).toBeInTheDocument();
    expect(summaryBlock()).toHaveTextContent(
      `Compras · del 01/10/2026 al 31/12/2026 · desde ${formatWholeEuros(minStop)} €`,
    );
    expect(summaryBlock()).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByText('Mostrando:')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
  });
});

describe('empty states (INS-04, D-05, RESEARCH Pitfall 7)', () => {
  it('keeps the toolbar when the applied filters match nothing, and Limpiar filtros recovers', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    apply({ from: '2027-01-01' });
    const heading = screen.getByRole('heading', { name: 'Nada que mostrar con estos filtros' });
    expect(heading).toBeInTheDocument();
    expect(
      screen.getByText(/^Ningún gasto cumple los filtros aplicados\. Amplía el rango/),
    ).toBeInTheDocument();
    expect(tile('Total').getByText('0,00 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gasto por mes' })).toBeNull();

    // The filters can still be changed from the empty state.
    expect(openSheet()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    fireEvent.click(
      within(heading.parentElement as HTMLElement).getByRole('button', {
        name: 'Limpiar filtros',
      }),
    );
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
  });

  it('shows the reversed-dates copy once a Desde after Hasta is applied, never a crash', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    apply({ from: '2026-12-31', to: '2026-10-01' });
    expect(screen.getByText(/^La fecha Desde es posterior a Hasta\./)).toBeInTheDocument();
    expect(screen.queryByText(/^Ningún gasto cumple/)).toBeNull();
  });
});

describe('a category deleted while it is applied (T-03-07)', () => {
  const PLANTAS = { id: 'cus:plantas', label: 'Plantas', color: 'teal' } as const;

  it('reads as no category in the line and the badge, and filters nothing', () => {
    act(() => {
      useTagsStore.setState({
        byToken: { [TOKEN]: { ...EMPTY_TAGS, customCategories: [PLANTAS] } },
      });
    });
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    apply({ category: PLANTAS.id });
    expect(summaryBlock()).toHaveTextContent('Plantas');

    act(() => {
      useTagsStore.setState({ byToken: {} });
    });

    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(within(openSheet()).getByLabelText('Categoría')).toHaveValue('');
  });
});

describe('a data refresh while the sheet is open (INS-01 concurrency)', () => {
  it('keeps the draft in the sheet and recomputes the figures with the applied filters', () => {
    const { rerender } = render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    apply({ category: 'GROCERIES' });
    expect(tile('Total').getByText('65,50 €')).toBeInTheDocument();
    const dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: '2026-11-01' } });

    const larger = inline([
      entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
      entry('a2', '2026-11-10', '-100.00', 'TRANSPORT', 'mem-b'),
      entry('a3', '2026-12-02', '-25.50', 'GROCERIES'),
      entry('a4', '2026-12-03', '-10.00', 'GROCERIES'),
      entry('a5', '2026-12-04', '-90.00', 'TRANSPORT', 'mem-b'),
    ]);
    rerender(<Shell ledger={larger} token={TOKEN} today={TODAY} />);

    expect(within(screen.getByRole('dialog')).getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(within(screen.getByRole('dialog')).getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(tile('Total').getByText('75,50 €')).toBeInTheDocument();
  });
});

describe('applied filters and the tab switch (D-06 of Phase 03)', () => {
  it('keeps the applied filters across a tab switch and writes no new localStorage key', () => {
    const before = Object.keys(localStorage);
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    apply({ category: 'GROCERIES', from: '2026-11-01' });
    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    openSummary();

    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros (2)' })).toBeInTheDocument();
    expect(within(openSheet()).getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(Object.keys(localStorage)).toEqual(before);
  });

  it('applies on Enter inside the sheet form', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'TRANSPORT' },
    });
    const form = within(dialog).getByLabelText('Categoría').closest('form');
    if (form === null) throw new Error('no form');
    fireEvent.submit(form);
    expect(tile('Total').getByText('100,00 €')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
