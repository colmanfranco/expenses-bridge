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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { CategorySheet } from './CategorySheet.tsx';
import { ExpenseList } from './ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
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

function entry(id: string, description: string, date: string): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category: 'UNCATEGORIZED',
    categoryCustom: '',
  };
}

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

// Invented names that must never match a keyword suggestion (02-07).
const loremLedger = inline([
  entry('e1', 'Lorem', '2026-12-02'),
  entry('e2', 'lorém ', '2026-11-15'),
  entry('e3', 'Ipsum', '2026-12-01'),
]);

function rowNamed(name: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((li) => within(li).queryAllByText(name).length > 0);
  if (!item) throw new Error(`no row named ${name}`);
  return item;
}

function rowNames(): (string | null | undefined)[] {
  return screen.getAllByRole('listitem').map((li) => li.querySelector('.truncate')?.textContent);
}

function chips(dialog: HTMLElement): HTMLElement[] {
  return within(dialog)
    .getAllByRole('button')
    .filter((button) => button.hasAttribute('aria-pressed'));
}

function pillOf(row: HTMLElement, label: string): HTMLElement {
  const text = within(row).getAllByText(label)[0] as HTMLElement;
  return text.parentElement as HTMLElement;
}

describe('CategorySheet', () => {
  it('tags a name from a row, keeps it after a reload and applies it to a later expense', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    const order = rowNames();

    await user.click(
      screen.getByRole('button', {
        name: 'Sin categoría, sin categoría. Cambiar categoría de Lorem',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    expect(chips(dialog).map((chip) => chip.textContent)).toEqual([
      'Sin categoría',
      'Transporte',
      'Viajes y alojamiento',
      'Ocio',
      'Regalos',
      'Supermercado',
      'Restaurantes',
      'Hogar',
      'Deporte',
      'Salud',
      'Otros',
    ]);

    await user.click(within(dialog).getByRole('button', { name: 'Restaurantes' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    for (const name of ['Lorem', 'lorém']) {
      const pill = pillOf(rowNamed(name), 'Restaurantes');
      expect(pill).toHaveClass('bg-(--cat)');
      expect(pill).toHaveAttribute('data-cat', 'orange');
    }
    expect(within(rowNamed('Ipsum')).getByText('Sin categoría')).toBeInTheDocument();
    expect(rowNames()).toEqual(order);

    const stored = JSON.parse(localStorage.getItem('eb:tags') as string);
    expect(stored.version).toBe(1);
    expect(stored.state.byToken[TOKEN].nameRules.lorem).toBe('std:restaurantes');

    // A reload, and a later snapshot that holds one more expense with the same name.
    cleanup();
    // setState on a persisted store writes the emptied state, so the stored blob is put back first.
    const saved = localStorage.getItem('eb:tags') as string;
    useTagsStore.setState({ byToken: {} });
    localStorage.setItem('eb:tags', saved);
    await useTagsStore.persist.rehydrate();
    renderAll(
      <ExpenseList
        ledger={inline([
          entry('e1', 'Lorem', '2026-12-02'),
          entry('e2', 'lorém ', '2026-11-15'),
          entry('e4', 'LOREM', '2026-12-05'),
        ])}
        token={TOKEN}
      />,
    );
    const pills = screen.getAllByRole('button', { name: /Cambiar categoría de/ });
    expect(pills).toHaveLength(3);
    for (const pill of pills) expect(pill).toHaveAccessibleName(/^Restaurantes, confirmada/);
  });

  it('marks the current category in the sheet with aria-pressed, a ring and a check', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    await user.click(screen.getByRole('button', { name: 'Restaurantes' }));

    await user.click(
      screen.getAllByRole('button', { name: /^Restaurantes, confirmada/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    for (const chip of chips(dialog)) {
      const current = chip.textContent === 'Restaurantes';
      expect(chip).toHaveAttribute('aria-pressed', String(current));
      expect(chip.classList.contains('ring-black')).toBe(current);
      expect(chip.querySelector('svg') !== null).toBe(current);
    }
  });

  it('stores an explicit none, shows it as the current choice and keeps the order', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    const order = rowNames();
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    await user.click(screen.getByRole('button', { name: 'Restaurantes' }));
    await user.click(
      screen.getAllByRole('button', { name: /^Restaurantes, confirmada/ })[0] as HTMLElement,
    );
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Sin categoría' }),
    );

    const stored = JSON.parse(localStorage.getItem('eb:tags') as string);
    expect(stored.state.byToken[TOKEN].nameRules.lorem).toBe('none');
    for (const name of ['Lorem', 'lorém']) {
      expect(within(rowNamed(name)).getByRole('button')).toHaveAccessibleName(
        `Sin categoría, confirmada. Cambiar categoría de ${name}`,
      );
    }
    expect(rowNames()).toEqual(order);

    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: 'Sin categoría', pressed: true }),
    ).toHaveClass('ring-2', 'ring-black');
    expect(
      chips(dialog).filter((chip) => chip.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(1);
  });

  it('offers no tagging control on locked, income and settle-up rows, and one on SETTLED', () => {
    renderAll(<ExpenseList ledger={normalize(snapshot)} token={TOKEN} />);
    const locked = rowNamed('Supermercado');
    expect(
      within(locked).queryByRole('button', { name: /Cambiar categoría de Supermercado/ }),
    ).toBeNull();
    expect(locked.querySelector('[data-cat] svg')).not.toBeNull();
    for (const name of ['Nómina compartida', 'Liquidación']) {
      expect(
        within(rowNamed(name)).queryByRole('button', { name: /Cambiar categoría/ }),
      ).toBeNull();
    }
    expect(
      within(rowNamed('Gasto saldado')).getByRole('button', {
        name: /Cambiar categoría de Gasto saldado/,
      }),
    ).toBeInTheDocument();
  });

  it('renders a name that looks like markup as text and adds no img', async () => {
    const user = userEvent.setup();
    const markup = '<img src=x onerror=alert(1)>';
    const { container } = renderAll(
      <ExpenseList ledger={inline([entry('m1', markup, '2026-12-02')])} token={TOKEN} />,
    );
    expect(within(rowNamed(markup)).getByText(markup)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: `Sin categoría, sin categoría. Cambiar categoría de ${markup}`,
      }),
    );
    expect(screen.getByRole('dialog', { name: `Categoría de «${markup}»` })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('scrolls inside the viewport and clamps chip labels to two lines', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('max-h-[85dvh]', 'overflow-y-auto');
    for (const chip of chips(dialog)) {
      expect(chip.querySelector('span')).toHaveClass('line-clamp-2');
    }
  });
  describe('scope toggle', () => {
    // x-1 is newer, so it is the first row and x-2 the second.
    const pair = () =>
      inline([entry('x-1', 'Lorem', '2026-12-02'), entry('x-2', 'Lorem', '2026-12-01')]);
    const rowButton = (index: number) =>
      within(screen.getAllByRole('listitem')[index] as HTMLElement).getByRole('button');

    it('tags every row with Todos and pins one row with Solo este', async () => {
      const user = userEvent.setup();
      renderAll(<ExpenseList ledger={pair()} token={TOKEN} />);

      await user.click(rowButton(1));
      const group = screen.getByRole('group', { name: 'Aplicar a' });
      expect(within(group).getByRole('radio', { name: 'Solo este' })).not.toBeChecked();
      expect(within(group).getByRole('radio', { name: 'Todos "Lorem" (2)' })).toBeChecked();

      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Restaurantes' }),
      );
      expect(rowButton(0)).toHaveAccessibleName(/^Restaurantes, confirmada/);
      expect(rowButton(1)).toHaveAccessibleName(/^Restaurantes, confirmada/);
      expect(screen.getByRole('status')).toHaveTextContent('Categoría de «Lorem»: Restaurantes.');

      await user.click(rowButton(1));
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ocio' }));

      expect(rowButton(1)).toHaveAccessibleName(/^Ocio, solo este movimiento/);
      expect(rowButton(0)).toHaveAccessibleName(/^Restaurantes, confirmada/);
      const stored = JSON.parse(localStorage.getItem('eb:tags') as string);
      expect(stored.state.byToken[TOKEN].exceptions['x-2']).toBe('std:ocio');
      expect(stored.state.byToken[TOKEN].nameRules.lorem).toBe('std:restaurantes');
    });

    const open = async (user: ReturnType<typeof userEvent.setup>, index: number) =>
      user.click(rowButton(index));
    const pick = async (user: ReturnType<typeof userEvent.setup>, label: string) =>
      user.click(within(screen.getByRole('dialog')).getByRole('button', { name: label }));
    const stored = () => JSON.parse(localStorage.getItem('eb:tags') as string).state.byToken[TOKEN];

    it('Todos puts the opener back on the rule and leaves other exceptions alone', async () => {
      const user = userEvent.setup();
      const ledger = inline([
        entry('x-1', 'Lorem', '2026-12-03'),
        entry('x-2', 'Lorem', '2026-12-02'),
        entry('x-3', 'Lorem', '2026-12-01'),
      ]);
      renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
      await open(user, 1);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Ocio');
      await open(user, 2);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Salud');
      expect(stored().exceptions).toEqual({ 'x-2': 'std:ocio', 'x-3': 'std:salud' });

      await open(user, 1);
      expect(screen.getByRole('radio', { name: /^Todos "/ })).toBeChecked();
      await pick(user, 'Supermercado');
      expect(rowButton(0)).toHaveAccessibleName(/^Supermercado, confirmada/);
      expect(rowButton(1)).toHaveAccessibleName(/^Supermercado, confirmada/);
      expect(rowButton(2)).toHaveAccessibleName(/^Salud, solo este movimiento/);
      expect(stored().exceptions).toEqual({ 'x-3': 'std:salud' });
    });

    it('Solo este stores an exception even when it equals the rule', async () => {
      const user = userEvent.setup();
      renderAll(<ExpenseList ledger={pair()} token={TOKEN} />);
      await open(user, 0);
      await pick(user, 'Supermercado');
      await open(user, 0);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Supermercado');
      expect(stored().exceptions['x-1']).toBe('std:supermercado');
      expect(rowButton(0)).toHaveAccessibleName(/^Supermercado, solo este movimiento/);
    });

    it('Solo este with Sin categoría stores none and keeps the rule for the others', async () => {
      const user = userEvent.setup();
      renderAll(<ExpenseList ledger={pair()} token={TOKEN} />);
      await open(user, 0);
      await pick(user, 'Supermercado');
      await open(user, 0);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Sin categoría');
      expect(stored().exceptions['x-1']).toBe('none');
      expect(rowButton(0)).toHaveAccessibleName(/^Sin categoría, solo este movimiento/);
      expect(rowButton(1)).toHaveAccessibleName(/^Supermercado, confirmada/);
    });

    it('counts only unlocked rows and never changes a Tricount-locked row', async () => {
      const user = userEvent.setup();
      const ledger = inline([
        entry('x-1', 'Lorem', '2026-12-03'),
        entry('x-2', 'Lorem', '2026-12-02'),
        { ...entry('x-3', 'Lorem', '2026-12-01'), category: 'TRANSPORT' },
      ]);
      renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
      await open(user, 0);
      expect(screen.getByRole('radio', { name: 'Todos "Lorem" (2)' })).toBeChecked();
      await pick(user, 'Ocio');
      expect(rowButton(1)).toHaveAccessibleName(/^Ocio, confirmada/);
      const locked = screen.getAllByRole('listitem')[2] as HTMLElement;
      expect(within(locked).getByText('Transporte')).toBeInTheDocument();
      expect(within(locked).queryByText('Ocio')).toBeNull();
    });

    it('shows a markup-like name as text in the Todos segment', async () => {
      const user = userEvent.setup();
      const markup = '<img src=x onerror=alert(1)>';
      const { container } = renderAll(
        <ExpenseList ledger={inline([entry('m1', markup, '2026-12-02')])} token={TOKEN} />,
      );
      await open(user, 0);
      const radio = screen.getByRole('radio', { name: `Todos "${markup}" (1)` });
      expect(radio.parentElement).toHaveTextContent(`Todos "${markup}" (1)`);
      expect(container.querySelector('img')).toBeNull();
      expect(document.querySelector('img')).toBeNull();
    });

    it('clamps a 60-character name in the title and truncates the Todos segment', async () => {
      const user = userEvent.setup();
      const long = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do'.slice(0, 60);
      renderAll(<ExpenseList ledger={inline([entry('l1', long, '2026-12-02')])} token={TOKEN} />);
      await open(user, 0);
      expect(screen.getByRole('heading', { name: `Categoría de «${long}»` })).toHaveClass(
        'line-clamp-2',
      );
      const radio = screen.getByRole('radio', { name: `Todos "${long}" (1)` });
      expect(radio.parentElement?.querySelector('span')).toHaveClass('truncate');
    });

    it('offers no scope toggle in a sheet opened without scopeCount', () => {
      render(
        <CategorySheet
          name="Lorem"
          currentId={null}
          custom={[]}
          onPick={() => {}}
          onClose={() => {}}
        />,
      );
      expect(screen.queryByRole('radio')).toBeNull();
    });
  });
});
