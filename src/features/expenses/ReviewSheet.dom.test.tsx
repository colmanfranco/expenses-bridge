import {
  cleanup,
  fireEvent,
  type RenderResult,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { ExpenseList } from './ExpenseList.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The list opens on Por mes; these tests read the full list, so they switch to Todos first.
function renderAll(ui: ReactElement): RenderResult {
  const result = render(ui);
  fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
  return result;
}

const snapshot = snapshotSchema.parse(syntheticSnapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

function entry(
  id: string,
  description: string,
  date: string,
  category = 'UNCATEGORIZED',
): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category,
    categoryCustom: '',
  };
}

// Mercadona x2 (GROCERIES), Taxi x1 (TRANSPORT), Lorem (no keyword), Bolt (Tricount ENTERTAINMENT).
const ledgerEntries = (): Snapshot['entries'] => [
  entry('x-1', 'Mercadona', '2026-12-05 10:00:00.000000'),
  entry('x-2', 'Mercadona', '2026-12-04 10:00:00.000000'),
  entry('x-3', 'Taxi', '2026-12-03 10:00:00.000000'),
  entry('x-4', 'Lorem', '2026-12-02 10:00:00.000000'),
  entry('x-5', 'Bolt', '2026-12-01 10:00:00.000000', 'ENTERTAINMENT'),
];
const ledger = inline(ledgerEntries());

function rowNamed(name: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((li) => within(li).queryAllByText(name).length > 0 && li.querySelector('[data-cat]'));
  if (!item) throw new Error(`no row named ${name}`);
  return item;
}

async function openReview(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Revisar sugerencias pendientes' }));
  return screen.getByRole('dialog', { name: 'Revisar sugerencias' });
}

function snapshotOf(entries: Snapshot['entries']): Snapshot {
  return {
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  };
}

// Renders the real App over the in-memory Tricount and opens the Todos list.
async function renderWithTricount(
  user: ReturnType<typeof userEvent.setup>,
  seed: Snapshot,
): Promise<ReturnType<typeof installTricountApi>> {
  vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  const api = installTricountApi({ snapshot: seed });
  renderApp(seed);
  await user.click(await screen.findByRole('radio', { name: 'Todos' }));
  return api;
}

// Holds every write POST until `release` is called, so a test can look at the progress sheet.
function holdWrites(): () => void {
  const real = globalThis.fetch;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    init?.method === 'POST' ? gate.then(() => real(input, init)) : real(input, init),
  );
  return release;
}

describe('Confirming suggestions writes them to Tricount (tracer, D-05, D-17, SYNC-03)', () => {
  // Mercadona: two stored GROCERIES expenses and one untagged (its suggestion comes from the history);
  // Taxi: two untagged expenses (keyword suggestion).
  const seed = () =>
    snapshotOf([
      entry('m-1', 'Mercadona', '2026-12-05 10:00:00.000000', 'GROCERIES'),
      entry('m-2', 'Mercadona', '2026-12-04 10:00:00.000000', 'GROCERIES'),
      entry('m-3', 'Mercadona', '2026-12-03 10:00:00.000000'),
      entry('t-1', 'Taxi', '2026-12-02 10:00:00.000000'),
      entry('t-2', 'Taxi', '2026-12-01 10:00:00.000000'),
    ]);

  it('writes exactly the suggested expenses of the ticked names through the progress sheet', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, seed());
    const release = holdWrites();

    const dialog = await openReview(user);
    expect(within(dialog).getByText('2 de 2 seleccionadas')).toBeInTheDocument();
    // Each name shows how many expenses will be written: the untagged ones only (SYNC-03).
    expect(within(dialog).getByText(/^1 × ·/)).toBeInTheDocument();
    expect(within(dialog).getByText(/^2 × ·/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));

    const progress = await screen.findByRole('dialog', { name: 'Confirmar sugerencias' });
    expect(await within(progress).findByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Guardando 1 de 3…',
    );
    expect(api.puts).toEqual([]);
    release();
    expect(await within(progress).findByText('3 guardados')).toBeInTheDocument();

    // Only the three suggestion rows are written: the two stored Mercadona rows get no PUT.
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['m-3', 't-1', 't-2']);
    const byId = Object.fromEntries(api.puts.map((put) => [put.entryId, put]));
    expect(byId['m-3']).toMatchObject({ category: 'GROCERIES', categoryCustom: '' });
    expect(byId['t-1']).toMatchObject({ category: 'TRANSPORT', categoryCustom: '' });
    expect(byId['t-2']).toMatchObject({ category: 'TRANSPORT', categoryCustom: '' });

    const closers = within(progress).getAllByRole('button', { name: 'Cerrar' });
    await user.click(closers[closers.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Revisar sugerencias pendientes' })).toBeNull();
    for (const item of screen.getAllByRole('listitem')) {
      expect(item.querySelector('.border-dashed')).toBeNull();
    }
    expect(within(rowNamed('Taxi')).getByText('Transporte').parentElement).toHaveClass(
      'bg-(--cat)',
    );
  });
});

// Waits for the progress sheet's result and closes it, leaving the list as Tricount now holds it.
async function closeProgress(user: ReturnType<typeof userEvent.setup>, saved: string) {
  const progress = await screen.findByRole('dialog', { name: 'Confirmar sugerencias' });
  expect(await within(progress).findByText(saved)).toBeInTheDocument();
  const closers = within(progress).getAllByRole('button', { name: 'Cerrar' });
  await user.click(closers[closers.length - 1] as HTMLElement);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

const strip = () => screen.queryByRole('button', { name: 'Revisar sugerencias pendientes' });

describe('ReviewSheet confirm (CAT-06, D-05, D-12)', () => {
  it('counts pending names, lists them by category and confirms them to Tricount in one action', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(ledgerEntries()));

    expect(strip()).toHaveTextContent('2 sugerencias pendientes · Revisar');

    const dialog = await openReview(user);
    const headings = within(dialog)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Compras1 nombre', 'Transporte1 nombre']);
    expect(within(dialog).getByRole('checkbox', { name: /Mercadona/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Taxi/ })).toBeChecked();
    expect(within(dialog).getByText(/^2 × · 20,00\s€$/)).toBeInTheDocument();
    expect(within(dialog).getByText('2 de 2 seleccionadas')).toBeInTheDocument();
    // Nothing is written before the explicit confirm.
    expect(api.puts).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    await closeProgress(user, '3 guardados');

    expect(api.puts.map((put) => [put.entryId, put.category]).sort()).toEqual([
      ['x-1', 'GROCERIES'],
      ['x-2', 'GROCERIES'],
      ['x-3', 'TRANSPORT'],
    ]);
    // The Tricount-categorized row is untouched, and no local rule is stored (D-01).
    expect(api.puts.some((put) => put.entryId === 'x-5')).toBe(false);
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();
    expect(strip()).toBeNull();
    expect(within(rowNamed('Mercadona')).getAllByText('Compras')[0]?.parentElement).toHaveClass(
      'bg-(--cat)',
    );
    expect(within(rowNamed('Taxi')).getByText('Transporte').parentElement).toHaveClass(
      'bg-(--cat)',
    );
  });
});

describe('ReviewSheet interactions (D-05, D-12, D-16)', () => {
  it('leaves an unticked name pending and writes only the ticked one', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(ledgerEntries()));
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('checkbox', { name: /Taxi/ }));
    expect(within(dialog).getByText('1 de 2 seleccionadas')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    await closeProgress(user, '2 guardados');

    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['x-1', 'x-2']);
    expect(strip()).toHaveTextContent('1 sugerencia pendiente · Revisar');
    const taxi = within(rowNamed('Taxi')).getByText('Transporte').parentElement as HTMLElement;
    expect(taxi).toHaveClass('border-dashed');
  });

  it('retargets a name in a draft sheet without a scope toggle and writes nothing until confirm', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(ledgerEntries()));
    const dialog = await openReview(user);

    await user.click(
      within(dialog).getByRole('button', { name: /Cambiar categoría de Mercadona/ }),
    );
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Mercadona»' });
    expect(within(draft).queryByRole('radio')).toBeNull();
    await user.click(within(draft).getByRole('button', { name: 'Alquiler y cargos' }));

    expect(screen.queryByRole('dialog', { name: 'Categoría de «Mercadona»' })).toBeNull();
    const review = screen.getByRole('dialog', { name: 'Revisar sugerencias' });
    const headings = within(review)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Transporte1 nombre', 'Alquiler y cargos1 nombre']);
    expect(within(review).getByRole('checkbox', { name: /Mercadona/ })).toBeChecked();
    expect(api.puts).toEqual([]);

    await user.click(within(review).getByRole('button', { name: 'Confirmar seleccionadas' }));
    await closeProgress(user, '3 guardados');
    expect(api.puts.map((put) => [put.entryId, put.category]).sort()).toEqual([
      ['x-1', 'RENT_AND_UTILITIES'],
      ['x-2', 'RENT_AND_UTILITIES'],
      ['x-3', 'TRANSPORT'],
    ]);
  });

  it('offers no Sin categoría chip in the draft sheet (Pitfall 7)', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(ledgerEntries()));
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('button', { name: /Cambiar categoría de Taxi/ }));
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Taxi»' });
    expect(within(draft).getByRole('button', { name: 'Alquiler y cargos' })).toBeInTheDocument();
    expect(within(draft).queryByRole('button', { name: 'Sin categoría' })).toBeNull();
    expect(api.puts).toEqual([]);
  });

  it('toggles every tick with Desmarcar todas and Marcar todas and disables confirm at zero', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('button', { name: 'Desmarcar todas' }));
    expect(within(dialog).getByText('0 de 2 seleccionadas')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' })).toBeDisabled();
    expect(within(dialog).getByRole('checkbox', { name: /Taxi/ })).not.toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Marcar todas' }));
    expect(within(dialog).getByText('2 de 2 seleccionadas')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' })).toBeEnabled();
    expect(within(dialog).getByRole('button', { name: 'Desmarcar todas' })).toBeInTheDocument();
  });

  it('writes nothing when the review is closed after unticking and retargeting', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(ledgerEntries()));
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('checkbox', { name: /Taxi/ }));
    await user.click(
      within(dialog).getByRole('button', { name: /Cambiar categoría de Mercadona/ }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Categoría de «Mercadona»' })).getByRole('button', {
        name: 'Alquiler y cargos',
      }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Revisar sugerencias' })).getByRole('button', {
        name: 'Cerrar',
      }),
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.puts).toEqual([]);
    expect(localStorage.getItem('eb:tags')).toBeNull();
    expect(strip()).toHaveTextContent('2 sugerencias pendientes · Revisar');
  });

  it('writes a single suggested expense with the optimistic write and no progress sheet', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(
      user,
      snapshotOf([entry('x-1', 'Taxi', '2026-12-03 10:00:00.000000')]),
    );
    const dialog = await openReview(user);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'x-1', category: 'TRANSPORT', categoryCustom: '' }]),
    );
    expect(screen.queryByRole('dialog', { name: 'Confirmar sugerencias' })).toBeNull();
    await waitFor(() => expect(strip()).toBeNull());
    expect(within(rowNamed('Taxi')).getByText('Transporte').parentElement).toHaveClass(
      'bg-(--cat)',
    );
  });
});

describe('ReviewSheet with an empty list', () => {
  it('shows No quedan sugerencias pendientes. and no footer', () => {
    render(<ReviewSheet pending={[]} custom={[]} onConfirm={() => {}} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Revisar sugerencias' });
    expect(within(dialog).getByText('No quedan sugerencias pendientes.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Confirmar seleccionadas' })).toBeNull();
  });
});

// D-11, D-05: a suggestion of a category Tricount cannot store is counted and listed, but cannot be
// confirmed until another category is drafted for it. 'Lorem' has two expenses stored with a 41-code-
// point text and a third with none (its history suggestion is that long category); 'Taxi' has two
// untagged expenses (keyword suggestion TRANSPORT).
describe('ReviewSheet with a category Tricount cannot store (D-11, D-05)', () => {
  const LONG = 'L'.padEnd(41, 'x');
  const seed = () =>
    snapshotOf([
      {
        ...entry('l-1', 'Lorem', '2026-12-06 10:00:00.000000', 'OTHER'),
        categoryCustom: LONG,
      },
      {
        ...entry('l-2', 'Lorem', '2026-12-05 10:00:00.000000', 'OTHER'),
        categoryCustom: LONG,
      },
      entry('l-3', 'Lorem', '2026-12-04 10:00:00.000000'),
      entry('t-1', 'Taxi', '2026-12-03 10:00:00.000000'),
      entry('t-2', 'Taxi', '2026-12-02 10:00:00.000000'),
    ]);
  // es.notAssignableRow, spelled out as the other copy in these tests.
  const ROW_HINT = 'Tricount no admite este nombre de categoría (más de 40 caracteres).';

  it('lists the name unticked with its checkbox disabled and the reason, and still counts it', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, seed());
    expect(strip()).toHaveTextContent('2 sugerencias pendientes · Revisar');
    const dialog = await openReview(user);

    const lorem = within(dialog).getByRole('checkbox', { name: /Lorem/ });
    expect(lorem).toBeDisabled();
    expect(lorem).not.toBeChecked();
    expect(lorem).toHaveAccessibleDescription(ROW_HINT);
    expect(within(dialog).getByText(ROW_HINT)).toBeVisible();
    expect(within(dialog).getByRole('checkbox', { name: /Taxi/ })).toBeChecked();
    // Honest count: both pending names, one of them selected.
    expect(within(dialog).getByText('1 de 2 seleccionadas')).toBeInTheDocument();

    // 'Marcar todas' skips it, whichever way the button is toggled.
    await user.click(within(dialog).getByRole('button', { name: 'Desmarcar todas' }));
    expect(within(dialog).getByText('0 de 2 seleccionadas')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Marcar todas' }));
    expect(within(dialog).getByText('1 de 2 seleccionadas')).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: /Lorem/ })).not.toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    await closeProgress(user, '2 guardados');
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['t-1', 't-2']);
    // No write carried the long text, and its suggestion is still pending.
    expect(api.puts.some((put) => put.categoryCustom === LONG)).toBe(false);
    expect(strip()).toHaveTextContent('1 sugerencia pendiente · Revisar');
  });

  it('enables and ticks the name once an assignable category is drafted for it, and confirms that one', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, seed());
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('button', { name: /Cambiar categoría de Lorem/ }));
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    expect(within(draft).getByRole('button', { name: LONG })).toBeDisabled();
    await user.click(within(draft).getByRole('button', { name: 'Alquiler y cargos' }));

    const lorem = within(dialog).getByRole('checkbox', { name: /Lorem/ });
    expect(lorem).toBeEnabled();
    expect(lorem).toBeChecked();
    expect(within(dialog).queryByText(ROW_HINT)).toBeNull();
    expect(within(dialog).getByText('2 de 2 seleccionadas')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: /Taxi/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    await waitFor(() =>
      expect(api.puts).toEqual([
        { entryId: 'l-3', category: 'RENT_AND_UTILITIES', categoryCustom: '' },
      ]),
    );
  });
});
