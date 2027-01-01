import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { formatEur } from '../../domain/format.ts';
import type { MonthBucket } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { Shell } from '../shell/Shell.tsx';
import { MonthTooltip } from './MonthlyCard.tsx';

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

// The transparent per-month hit rects, oldest month first.
const hits = () => [...monthlyCard().querySelectorAll('rect.fill-transparent')];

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
  it('opens the month sheet from a column tap, with total, count and one row per category', () => {
    openResumen();
    expect(hits()).toHaveLength(4);

    const november = hits()[2];
    if (november === undefined) throw new Error('no hit rect');
    fireEvent.click(november);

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

  it('opens the chosen month from the select', () => {
    openResumen();
    fireEvent.change(screen.getByLabelText(es.monthPick), { target: { value: '2026-10' } });
    const dialog = screen.getByRole('dialog', { name: 'octubre 2026' });
    expect(sheetTotal(dialog)).toBe(ws(formatEur(30000)));
  });

  it('lists the months newest first in the select', () => {
    openResumen();
    const options = within(screen.getByLabelText(es.monthPick)).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      es.monthPickPrompt,
      'diciembre 2026',
      'noviembre 2026',
      'octubre 2026',
      'septiembre 2026',
    ]);
  });

  it('closes the sheet and opens Gastos for the month inside the applied range and category', () => {
    openResumen();
    applyResumenFilters({ category: 'GROCERIES', from: '2026-11-15' });

    fireEvent.change(screen.getByLabelText(es.monthPick), { target: { value: '2026-11' } });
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
    fireEvent.change(screen.getByLabelText(es.monthPick), { target: { value: '2026-11' } });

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

    fireEvent.change(screen.getByLabelText(es.monthPick), { target: { value: '2026-12' } });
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
    fireEvent.change(screen.getByLabelText(es.monthPick), { target: { value: '2026-10' } });

    const dialog = screen.getByRole('dialog', { name: 'octubre 2026' });
    expect(within(dialog).getByText(es.monthEmpty)).toBeInTheDocument();
    expect(within(dialog).queryAllByRole('listitem')).toHaveLength(0);
    expect(
      within(dialog).getByRole('button', { name: es.seeExpensesOf('octubre 2026') }),
    ).toBeDisabled();
  });
});

const bucket = (month: string, totalMinor: number, status: MonthBucket['status']): MonthBucket => ({
  month,
  status,
  totalMinor,
  count: 1,
  byCategory: new Map(),
  byPayer: new Map(),
});

describe('month tooltip content', () => {
  const months = [bucket('2026-11', 20000, 'full'), bucket('2026-12', 90000, 'running')];

  it('reads «mes · importe» and adds en curso for the running month', () => {
    const { rerender, container } = render(<MonthTooltip active label="2026-11" months={months} />);
    expect(ws(container.textContent ?? '')).toBe(ws(`noviembre 2026 · ${formatEur(20000)}`));
    rerender(<MonthTooltip active label="2026-12" months={months} />);
    expect(ws(container.textContent ?? '')).toBe(
      ws(`diciembre 2026 · ${formatEur(90000)} · en curso`),
    );
  });

  it('renders nothing when inactive or for an unknown month', () => {
    const { container, rerender } = render(
      <MonthTooltip active={false} label="2026-11" months={months} />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<MonthTooltip active label="2020-01" months={months} />);
    expect(container).toBeEmptyDOMElement();
  });
});
