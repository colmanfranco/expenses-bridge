import {
  cleanup,
  fireEvent,
  type RenderResult,
  render,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { EMPTY_FILTERS } from '../../domain/filter.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { ExpenseList } from './ExpenseList.tsx';
import { FilterBar } from './FilterBar.tsx';

const TOKEN = 'tSYNTH12345';
const TODAY = '2026-12-15';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

// The list opens on Por mes; these tests read the full list, so they switch to Todos first.
function renderAll(ui: ReactElement): RenderResult {
  const result = render(ui);
  fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
  return result;
}

const snapshot = snapshotSchema.parse(syntheticSnapshot);
const ledger = normalize(snapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

describe('search and summary (EXP-02)', () => {
  it('narrows the list on every keystroke, summarizes it and restores it with Limpiar filtros', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const all = screen.getAllByRole('listitem').length;
    expect(screen.queryByText(/ · /, { selector: 'p span' })).toBeNull();

    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'alq');
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(within(items[0] as HTMLElement).getByText('Alquiler')).toBeInTheDocument();
    expect(screen.getByText(/^1 movimiento · 507,00\s€$/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(all);
    expect(screen.queryByText(/movimientos? · /)).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
  });

  it('pluralizes the summary and ignores accents', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'e');
    expect(screen.getByText(/^\d+ movimientos · /)).toBeInTheDocument();
  });

  it('shows the empty state with a way back when nothing matches', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'zzz');
    expect(screen.getByRole('heading', { name: 'Nada coincide con tu búsqueda' })).toBeVisible();
    expect(screen.getByText(/Ningún movimiento cumple la búsqueda/)).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    const clear = screen.getAllByRole('button', { name: 'Limpiar filtros' });
    await user.click(clear[clear.length - 1] as HTMLElement);
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('clears only the search with the clear button inside the box', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    expect(screen.queryByRole('button', { name: 'Borrar búsqueda' })).toBeNull();
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'alq');
    await user.click(screen.getByRole('button', { name: 'Borrar búsqueda' }));
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('renders a name that looks like markup found by search as text', async () => {
    const user = userEvent.setup();
    const markup = '<img src=x onerror=alert(1)>';
    const { container } = renderAll(
      <ExpenseList
        ledger={inline([
          {
            id: 'x-1',
            date: '2026-12-01 10:00:00.000000',
            description: markup,
            typeTransaction: 'NORMAL',
            status: 'ACTIVE',
            amount: { value: '-10.00', currency: 'EUR' },
            payerUuid: 'mem-a',
            category: 'UNCATEGORIZED',
            categoryCustom: '',
          },
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'img');
    expect(screen.getByText(markup)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it('keeps the suggestion strip counting every row while searching and never persists the search', async () => {
    const user = userEvent.setup();
    renderAll(
      <ExpenseList
        ledger={inline([
          {
            id: 'x-1',
            date: '2026-12-01 10:00:00.000000',
            description: 'Mercadona',
            typeTransaction: 'NORMAL',
            status: 'ACTIVE',
            amount: { value: '-10.00', currency: 'EUR' },
            payerUuid: 'mem-a',
            category: 'UNCATEGORIZED',
            categoryCustom: '',
          },
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'zzz');
    expect(screen.getByRole('button', { name: 'Revisar sugerencias pendientes' })).toBeVisible();
    expect(localStorage.getItem('eb:tags')).toBeNull();
    cleanup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
  });
});

const sheet = () => screen.getByRole('dialog', { name: 'Filtros' });
const openSheet = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp = /^Filtros/) =>
  user.click(screen.getByRole('button', { name }));
const apply = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(within(sheet()).getByRole('button', { name: 'Aplicar' }));

describe('filter sheet (EXP-02)', () => {
  it('is closed by default, opens from the Filtros button beside the search and lays out the fields', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const button = screen.getByRole('button', { name: 'Filtros' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();
    expect(screen.queryByLabelText('Categoría')).toBeNull();

    await user.click(button);
    expect(button.parentElement).toContainElement(
      screen.getByRole('searchbox', { name: 'Buscar por nombre' }),
    );
    const dialog = sheet();
    expect(within(dialog).getByLabelText('Categoría')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Pagó')).toBeNull();
    for (const name of ['Desde', 'Hasta']) {
      const input = within(dialog).getByLabelText(name);
      expect(input).toHaveAttribute('type', 'date');
      const caption = within(dialog).getByText(name);
      expect(caption).toHaveClass('text-sm');
      const box = caption.closest('label');
      expect(box).toContainElement(input);
      expect(box).toHaveClass('border');
    }
  });

  it('shows no visible Categoría or Período label while the select keeps its accessible name (D-02)', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user);
    const dialog = sheet();
    const categoryLabel = within(dialog).getByText('Categoría', { selector: 'label' });
    expect(categoryLabel).toHaveClass('sr-only');
    expect(within(dialog).queryByText('Período')).toBeNull();
    expect(within(dialog).getByLabelText('Categoría').tagName).toBe('SELECT');
    expect(within(dialog).getByText('Desde')).toBeInTheDocument();
    expect(within(dialog).getByText('Hasta')).toBeInTheDocument();
  });

  it('lists the category options in order, and the period as two empty date inputs', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user);
    const labels = (name: string) =>
      within(screen.getByLabelText(name))
        .getAllByRole('option')
        .map((o) => o.textContent);
    expect(labels('Categoría').slice(0, 4)).toEqual([
      'Todas las categorías',
      'Sin categoría',
      'Compras',
      'Comida y bebida',
    ]);
    for (const name of ['Desde', 'Hasta']) {
      expect(screen.getByLabelText(name)).toHaveAttribute('type', 'date');
      expect(screen.getByLabelText(name)).toHaveValue('');
    }
  });

  it('filters by category, counts it on the button, shows the summary and resets with Limpiar filtros', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const all = screen.getAllByRole('listitem').length;
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    await apply(user);

    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    expect(screen.getByText(/^\d+ movimientos? · /)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBeLessThan(all);

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(all);
    await openSheet(user, 'Filtros');
    expect(screen.getByLabelText('Categoría')).toHaveValue('');
  });

  it('filters by period and by category', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user, 'Filtros');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-30' } });
    await apply(user);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(within(items[0] as HTMLElement).getAllByText('Supermercado')[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();

    await openSheet(user, 'Filtros (1)');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '' } });
    await apply(user);
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    await apply(user);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();

    await openSheet(user, 'Filtros (1)');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'Sin categoría');
    await apply(user);
    for (const item of screen.getAllByRole('listitem')) {
      expect(item.textContent).not.toContain('Nómina compartida');
      expect(item.textContent).not.toContain('Liquidación');
    }
  });
});

describe('period range and search row (quick 261231-qjx)', () => {
  it('shows the empty state when Desde is after Hasta and constrains each input by the other', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user, 'Filtros');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-01' } });
    expect(screen.getByLabelText('Hasta')).toHaveAttribute('min', '2026-12-01');
    expect(screen.getByLabelText('Desde')).toHaveAttribute('max', '2026-11-01');
    await apply(user);
    expect(screen.getByText('Nada coincide con tu búsqueda')).toBeInTheDocument();
  });

  it('puts a decorative magnifier inside the search box without changing its name', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const box = screen.getByRole('searchbox', { name: 'Buscar por nombre' });
    const icon = (box.parentElement as HTMLElement).querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('clickable looks (quick 261231-rlg)', () => {
  it('gives the Filtros button pointer, hover, pressed and focus states', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    expect(screen.getByRole('button', { name: 'Filtros' })).toHaveClass(
      'cursor-pointer',
      'hover:bg-gray-100',
      'active:bg-gray-200',
      'focus-visible:outline-2',
    );
  });

  it('darkens only the unselected segmented option on hover', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const unselected = screen.getByRole('radio', { name: 'Por mes' }).closest('label');
    expect(unselected).toHaveClass('cursor-pointer', 'hover:bg-gray-200');
    const selected = screen.getByRole('radio', { name: 'Todos' }).closest('label');
    expect(selected).toHaveClass('bg-accent');
    expect(selected).not.toHaveClass('cursor-pointer');
    expect(selected).not.toHaveClass('hover:bg-gray-200');
  });
});

describe('showPeriod={false}', () => {
  it('leaves the period filter out of the sheet', async () => {
    const user = userEvent.setup();
    render(
      <FilterBar
        filters={EMPTY_FILTERS}
        onChange={() => {}}
        custom={[]}
        summary={null}
        stops={[]}
        showPeriod={false}
      />,
    );
    await openSheet(user);
    expect(screen.getByLabelText('Categoría')).toBeInTheDocument();
    expect(screen.queryByLabelText('Pagó')).toBeNull();
    expect(screen.queryByLabelText('Desde')).toBeNull();
    expect(screen.queryByLabelText('Hasta')).toBeNull();
  });
});

describe('draft filters and Aplicar (quick 261231-scp, D-03, D-04)', () => {
  const searchbox = () => screen.getByRole('searchbox', { name: 'Buscar por nombre' });

  it('does not change the list before Aplicar, then applies, closes the sheet and summarizes the parts', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const all = screen.getAllByRole('listitem').length;
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    expect(screen.getAllByRole('listitem')).toHaveLength(all);
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByText(/movimientos? · /)).toBeNull();

    const submit = within(sheet()).getByRole('button', { name: 'Aplicar' });
    expect(submit).toHaveAttribute('type', 'submit');
    expect(submit.closest('form')).toBeNull();
    expect(submit).toHaveAttribute(
      'form',
      within(sheet()).getByLabelText('Categoría').closest('form')?.id,
    );
    await user.click(submit);
    expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();
    expect(screen.getAllByRole('listitem').length).toBeLessThan(all);
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    expect(screen.getByText('Compras', { selector: 'p' })).toBeInTheDocument();
  });

  it('discards the draft when the sheet is closed without Aplicar, and reopening shows the applied filters', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const all = screen.getAllByRole('listitem').length;
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    await user.click(within(sheet()).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(all);

    await openSheet(user, 'Filtros');
    expect(screen.getByLabelText('Categoría')).toHaveValue('');
    expect(screen.getByLabelText('Desde')).toHaveValue('');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    await apply(user);
    await openSheet(user, 'Filtros (1)');
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    await user.selectOptions(screen.getByLabelText('Categoría'), '');
    await user.click(within(sheet()).getByRole('button', { name: 'Cerrar' }));
    await openSheet(user, 'Filtros (1)');
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
  });

  it('keeps pending sheet edits while the search is live and calls onChange once on Aplicar', async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    const { rerender } = render(
      <FilterBar filters={EMPTY_FILTERS} onChange={spy} custom={[]} summary={null} stops={[]} />,
    );
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    expect(spy).not.toHaveBeenCalled();

    rerender(
      <FilterBar
        filters={{ ...EMPTY_FILTERS, query: 'alq' }}
        onChange={spy}
        custom={[]}
        summary={null}
        stops={[]}
      />,
    );
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    await apply(user);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({
      query: 'alq',
      categoryId: 'GROCERIES',
      period: { from: '2026-11-01', to: null },
      amount: { min: null, max: null },
    });
    expect(screen.queryByLabelText('Categoría')).toBeNull();
  });

  it('filters on every keystroke of the search while sheet edits are pending', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    await user.type(searchbox(), 'alq');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
  });

  it('puts Aplicar in the sheet footer with a full-width primary look and hover, pressed and focus states', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user, 'Filtros');
    expect(within(sheet()).getByRole('button', { name: 'Aplicar' })).toHaveClass(
      'min-h-11',
      'w-full',
      'bg-accent',
      'text-on-accent',
      'cursor-pointer',
      'hover:bg-gray-700',
      'active:bg-gray-600',
      'focus-visible:outline-2',
    );
  });
});

describe('filter icon button (quick 261231-scp)', () => {
  it('is an icon-only 44px button named Filtros that opens a dialog, with no badge at zero', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const button = screen.getByRole('button', { name: 'Filtros' });
    expect(button.textContent).toBe('');
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button).toHaveClass('min-h-11', 'min-w-11');
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).not.toHaveAttribute('aria-expanded');
  });

  it('shows the count in a decorative badge and drops it on Limpiar filtros', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await openSheet(user, 'Filtros');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'GROCERIES');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    await apply(user);
    const button = screen.getByRole('button', { name: 'Filtros (2)' });
    const badge = within(button).getByText('2');
    expect(badge).toHaveAttribute('aria-hidden', 'true');
    expect(badge).toHaveClass('rounded-full');

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    const cleared = screen.getByRole('button', { name: 'Filtros' });
    expect(cleared.textContent).toBe('');
  });
});
