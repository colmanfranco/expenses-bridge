import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { formatEur, formatShare } from '../../domain/format.ts';
import { share } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { stubChartSize } from '../../test-utils/chartSize.ts';
import { Shell } from '../shell/Shell.tsx';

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
  name: string,
  value: string,
  category = 'GROCERIES',
): Snapshot['entries'][number] => ({
  id,
  date: `${date} 10:00:00.000000`,
  description: name,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid: 'mem-a',
  category,
  categoryCustom: '',
});

// September to December 2026 (December is running under TODAY). November has two categories and
// rows on both sides of the 15th.
const ledger = inline([
  entry('s1', '2026-09-10', 'Alfa', '-100.00'),
  entry('o1', '2026-10-10', 'Beta', '-300.00'),
  entry('n1', '2026-11-05', 'Pan', '-60.00'),
  entry('n2', '2026-11-20', 'Gamma', '-40.00'),
  entry('n3', '2026-11-25', 'Bus', '-100.00', 'TRANSPORT'),
  entry('d1', '2026-12-02', 'Delta', '-900.00'),
]);

function openResumen() {
  render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
}

// The Resumen filters live in the shared bottom sheet: open it, fill the fields, press Aplicar.
function applyResumenFilters(values: { category?: string; from?: string; to?: string }) {
  fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
  const dialog = screen.getByRole('dialog', { name: 'Filtros' });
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
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
}

function monthlyCard() {
  const section = screen.getByRole('heading', { name: es.monthlyTitle }).closest('section');
  if (section === null) throw new Error('no monthly card');
  return section;
}

// The keyboard-button hit rect of a month row, found by its name «{mes año}: {importe}».
const monthRow = (name: string) =>
  within(monthlyCard()).getByRole('button', { name: new RegExp(`^${name}: `) });

// A month opens in the sheet through its row, as a user does.
const openMonth = (name: string) => fireEvent.click(monthRow(name));

// jest-dom collapses whitespace runs, the non-breaking spaces of es-ES included.
const ws = (text: string) => text.replace(/\s+/g, ' ');

// The month total is the first line of the sheet body.
const sheetTotal = (dialog: HTMLElement) => ws(dialog.querySelector('p')?.textContent ?? '');

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('month sheet (tracer: D-10, INS-01, INS-09)', () => {
  it('opens the month sheet from a row tap, with total, count and one row per category', () => {
    openResumen();
    // One button per month with data; the year chart has 12 rows, only these 4 have a sheet.
    expect(within(monthlyCard()).getAllByRole('button', { name: /: / })).toHaveLength(4);

    openMonth('noviembre 2026');

    const dialog = screen.getByRole('dialog', { name: 'noviembre 2026' });
    expect(sheetTotal(dialog)).toBe(ws(formatEur(20000)));
    expect(within(dialog).getByText(es.statCount(3))).toBeInTheDocument();
    const rows = within(dialog).getAllByRole('listitem');
    expect(rows.map((row) => ws(row.textContent ?? ''))).toEqual([
      ws(`Compras50 %${formatEur(10000)}`),
      ws(`Transporte50 %${formatEur(10000)}`),
    ]);
    // The rows only inform: no button lives inside one.
    for (const row of rows) expect(within(row).queryByRole('button')).toBeNull();
  });

  it('opens the chosen month from its row with the keyboard', () => {
    openResumen();
    const october = monthRow('octubre 2026');
    october.focus();
    fireEvent.keyDown(october, { key: 'Enter' });
    const dialog = screen.getByRole('dialog', { name: 'octubre 2026' });
    expect(sheetTotal(dialog)).toBe(ws(formatEur(30000)));
  });

  it('closes the sheet and opens Gastos for the month inside the applied range and category', () => {
    openResumen();
    applyResumenFilters({ category: 'GROCERIES', from: '2026-11-15' });

    openMonth('noviembre 2026');
    fireEvent.click(screen.getByRole('button', { name: es.seeExpensesOf('noviembre 2026') }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Gastos' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-15');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-11-30');
    // Only the GROCERIES row from the 15th on: not Pan (before), not Bus (other category).
    expect(
      screen.queryAllByText(/^(Alfa|Beta|Pan|Gamma|Bus|Delta)$/).map((node) => node.textContent),
    ).toEqual(['Gamma']);
  });
});

const prev = () => screen.getByRole('button', { name: es.prevMonth });
const next = () => screen.getByRole('button', { name: es.nextMonth });

describe('month sheet stepper and notes (D-10, D-14)', () => {
  it('steps through the months without closing and disables the ends', () => {
    openResumen();
    openMonth('noviembre 2026');

    fireEvent.click(prev());
    const october = screen.getByRole('dialog', { name: 'octubre 2026' });
    expect(sheetTotal(october)).toBe(ws(formatEur(30000)));

    fireEvent.click(prev());
    expect(screen.getByRole('dialog', { name: 'septiembre 2026' })).toBeInTheDocument();
    expect(prev()).toBeDisabled();
    expect(next()).toBeEnabled();
    // A full month carries no incomplete-month sentence.
    expect(within(screen.getByRole('dialog')).queryByText(/está en curso|recortado/)).toBeNull();

    fireEvent.click(next());
    fireEvent.click(next());
    fireEvent.click(next());
    expect(screen.getByRole('dialog', { name: 'diciembre 2026 (en curso)' })).toBeInTheDocument();
    expect(next()).toBeDisabled();
    expect(prev()).toBeEnabled();
  });

  it('names a running month and a month the Desde bound cuts', () => {
    openResumen();
    applyResumenFilters({ from: '2026-11-15' });

    openMonth('diciembre 2026');
    expect(
      within(screen.getByRole('dialog')).getByText(`${'Diciembre'} está en curso.`),
    ).toBeInTheDocument();
    fireEvent.click(prev());
    expect(
      within(screen.getByRole('dialog')).getByText(
        'Noviembre queda recortado por las fechas elegidas.',
      ),
    ).toBeInTheDocument();
  });

  it('says there is no spending in an empty month and disables Ver gastos', () => {
    render(
      <Shell
        ledger={inline([
          entry('a', '2026-09-10', 'Alfa', '-100.00'),
          entry('b', '2026-11-10', 'Gamma', '-50.00'),
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    openMonth('octubre 2026');

    const dialog = screen.getByRole('dialog', { name: 'octubre 2026' });
    expect(within(dialog).getByText(es.monthEmpty)).toBeInTheDocument();
    expect(within(dialog).queryAllByRole('listitem')).toHaveLength(0);
    expect(
      within(dialog).getByRole('button', { name: es.seeExpensesOf('octubre 2026') }),
    ).toBeDisabled();
  });
});

describe('month pie (D-17, D-24, D-26)', () => {
  const slices = (dialog: HTMLElement) => [...dialog.querySelectorAll('path[data-slice]')];

  it('draws one palette slice per category row, Sin categoría hatched, above the unchanged list', () => {
    render(
      <Shell
        ledger={inline([
          entry('a', '2026-11-05', 'Pan', '-60.00'),
          entry('b', '2026-11-06', 'Bus', '-40.00', 'TRANSPORT'),
          entry('c', '2026-11-07', 'Misc', '-25.00', 'UNCATEGORIZED'),
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    openMonth('noviembre 2026');

    const dialog = screen.getByRole('dialog', { name: 'noviembre 2026' });
    const found = slices(dialog);
    expect(found).toHaveLength(3);
    expect(found.map((slice) => slice.getAttribute('data-cat'))).toEqual(['green', 'blue', null]);
    const hatch = found[2]?.getAttribute('fill') ?? '';
    const id = /^url\(#(.+)\)$/.exec(hatch)?.[1] ?? '';
    const svg = found[2]?.closest('svg');
    expect(id).not.toBe('');
    expect(svg?.querySelector('pattern')?.getAttribute('id')).toBe(id);
    // The pie is decorative; the list stays the way in for a screen reader.
    expect(svg?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
  });

  it('draws no pie in a month without spending', () => {
    render(
      <Shell
        ledger={inline([
          entry('a', '2026-09-10', 'Alfa', '-100.00'),
          entry('b', '2026-11-10', 'Gamma', '-50.00'),
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    openMonth('octubre 2026');
    expect(slices(screen.getByRole('dialog'))).toHaveLength(0);
  });
});

describe('month pie readout (D-17, D-26)', () => {
  const slice = (dialog: HTMLElement, index: number) => {
    const found = dialog.querySelector(`path[data-slice="${index}"]`);
    if (found === null) throw new Error(`no slice ${index}`);
    return found;
  };
  const readout = (dialog: HTMLElement) => {
    const line = dialog.querySelector('[aria-live="polite"]');
    if (line === null) throw new Error('no readout');
    return line;
  };
  const text = (label: string, amount: number, total: number) =>
    ws(es.sliceReadout(label, formatEur(amount), formatShare(share(amount, total))));

  function openNovember() {
    render(
      <Shell
        ledger={inline([
          entry('a', '2026-10-05', 'Alfa', '-50.00'),
          entry('b', '2026-11-05', 'Pan', '-60.00'),
          entry('c', '2026-11-06', 'Bus', '-40.00', 'TRANSPORT'),
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    openMonth('noviembre 2026');
    return screen.getByRole('dialog', { name: 'noviembre 2026' });
  }

  it('shows the hint before any tap, in a polite live region', () => {
    const dialog = openNovember();
    expect(readout(dialog)).toHaveAttribute('aria-live', 'polite');
    expect(readout(dialog)).toHaveTextContent(es.pieHint);
  });

  it('names the category, amount and share of a tapped slice and outlines it', () => {
    const dialog = openNovember();
    fireEvent.click(slice(dialog, 1));
    expect(ws(readout(dialog).textContent ?? '')).toBe(text('Transporte', 4000, 10000));
    expect(slice(dialog, 1)).toHaveClass('stroke-gray-900');
    expect(slice(dialog, 1)).toHaveAttribute('stroke-width', '2');
    expect(slice(dialog, 0)).toHaveClass('stroke-surface');
    expect(slice(dialog, 0)).toHaveAttribute('stroke-width', '1');
  });

  it('shows the same readout when a slice is hovered', () => {
    const dialog = openNovember();
    fireEvent.mouseEnter(slice(dialog, 0));
    expect(ws(readout(dialog).textContent ?? '')).toBe(text('Compras', 6000, 10000));
  });

  it('resets the readout when the sheet steps to another month', () => {
    const dialog = openNovember();
    fireEvent.click(slice(dialog, 0));
    fireEvent.click(prev());
    expect(readout(screen.getByRole('dialog', { name: 'octubre 2026' }))).toHaveTextContent(
      es.pieHint,
    );
  });
});
