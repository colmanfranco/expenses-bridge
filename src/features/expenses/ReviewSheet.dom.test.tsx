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

// Mercadona x2 (Supermercado), Taxi x1 (Transporte), Lorem (no keyword), Bolt (Tricount Ocio, locked).
const ledger = inline([
  entry('x-1', 'Mercadona', '2026-12-05 10:00:00.000000'),
  entry('x-2', 'Mercadona', '2026-12-04 10:00:00.000000'),
  entry('x-3', 'Taxi', '2026-12-03 10:00:00.000000'),
  entry('x-4', 'Lorem', '2026-12-02 10:00:00.000000'),
  entry('x-5', 'Bolt', '2026-12-01 10:00:00.000000', 'ENTERTAINMENT'),
]);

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
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));

    const progress = await screen.findByRole('dialog', { name: 'Confirmar sugerencias' });
    expect(await within(progress).findByText('Guardando 1 de 3…')).toBeInTheDocument();
    expect(api.puts).toEqual([]);
    release();
    expect(await within(progress).findByText('3 guardados')).toBeInTheDocument();

    // Only the three suggestion rows are written: the two stored Mercadona rows get no PUT.
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['m-3', 't-1', 't-2']);
    const byId = Object.fromEntries(api.puts.map((put) => [put.entryId, put]));
    expect(byId['m-3']).toMatchObject({ category: 'GROCERIES', categoryCustom: '' });
    expect(byId['t-1']).toMatchObject({ category: 'TRANSPORT', categoryCustom: '' });
    expect(byId['t-2']).toMatchObject({ category: 'TRANSPORT', categoryCustom: '' });

    await user.click(within(progress).getByRole('button', { name: 'Cerrar' }));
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

describe('ReviewSheet tracer (CAT-06, D-12)', () => {
  it('counts pending names, lists them by category and confirms them as name rules in one action', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);

    const strip = screen.getByRole('button', { name: 'Revisar sugerencias pendientes' });
    expect(strip).toHaveTextContent('2 sugerencias pendientes · Revisar');

    const dialog = await openReview(user);
    const headings = within(dialog)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Transporte1 nombre', 'Supermercado1 nombre']);
    expect(within(dialog).getByRole('checkbox', { name: /Mercadona/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Taxi/ })).toBeChecked();
    expect(within(dialog).getByText(/^2 × · 20,00\s€$/)).toBeInTheDocument();
    expect(within(dialog).getByText('2 de 2 seleccionadas')).toBeInTheDocument();
    // Nothing is written before the explicit confirm.
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({
      mercadona: 'std:supermercado',
      taxi: 'std:transporte',
    });
    // 02.1-09: a local name rule no longer decides what a row shows, so the strip and the pills only
    // change once the confirm writes to Tricount (02.1-10 restores those assertions as PUTs).

    // The Tricount-locked row is untouched.
    const locked = within(rowNamed('Bolt')).getByText('Ocio').parentElement as HTMLElement;
    expect(locked).toHaveTextContent('desde Tricount');
    expect(Object.hasOwn(useTagsStore.getState().byToken[TOKEN]?.nameRules ?? {}, 'bolt')).toBe(
      false,
    );
  });
});

describe('ReviewSheet interactions (D-12, D-16)', () => {
  it('leaves an unticked name pending and counts the selection', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('checkbox', { name: /Taxi/ }));
    expect(within(dialog).getByText('1 de 2 seleccionadas')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    // The unticked name is not stored. (The strip drops with the written names once the confirm
    // writes to Tricount, 02.1-10; a local rule no longer decides what a row shows.)
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({
      mercadona: 'std:supermercado',
    });
  });

  it('retargets a name in a draft sheet without a scope toggle and writes nothing until confirm', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openReview(user);

    await user.click(
      within(dialog).getByRole('button', { name: /Cambiar categoría de Mercadona/ }),
    );
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Mercadona»' });
    expect(within(draft).queryByRole('radio')).toBeNull();
    await user.click(within(draft).getByRole('button', { name: 'Hogar' }));

    expect(screen.queryByRole('dialog', { name: 'Categoría de «Mercadona»' })).toBeNull();
    const review = screen.getByRole('dialog', { name: 'Revisar sugerencias' });
    const headings = within(review)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Transporte1 nombre', 'Hogar1 nombre']);
    expect(within(review).getByRole('checkbox', { name: /Mercadona/ })).toBeChecked();
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();

    await user.click(within(review).getByRole('button', { name: 'Confirmar seleccionadas' }));
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({
      mercadona: 'std:hogar',
      taxi: 'std:transporte',
    });
  });

  it('confirms an explicit none for a name drafted to Sin categoría', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('button', { name: /Cambiar categoría de Taxi/ }));
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Taxi»' });
    await user.click(within(draft).getByRole('button', { name: 'Sin categoría' }));

    const review = screen.getByRole('dialog', { name: 'Revisar sugerencias' });
    const headings = within(review)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Supermercado1 nombre', 'Sin categoría1 nombre']);
    await user.click(within(review).getByRole('button', { name: 'Confirmar seleccionadas' }));
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({
      mercadona: 'std:supermercado',
      taxi: 'none',
    });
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
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openReview(user);

    await user.click(within(dialog).getByRole('checkbox', { name: /Taxi/ }));
    await user.click(
      within(dialog).getByRole('button', { name: /Cambiar categoría de Mercadona/ }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Categoría de «Mercadona»' })).getByRole('button', {
        name: 'Hogar',
      }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Revisar sugerencias' })).getByRole('button', {
        name: 'Cerrar',
      }),
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();
    expect(localStorage.getItem('eb:tags')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Revisar sugerencias pendientes' }),
    ).toHaveTextContent('2 sugerencias pendientes · Revisar');
  });

  it('confirms the only pending name in one action', async () => {
    const user = userEvent.setup();
    renderAll(
      <ExpenseList
        ledger={inline([entry('x-1', 'Taxi', '2026-12-03 10:00:00.000000')])}
        token={TOKEN}
      />,
    );
    const dialog = await openReview(user);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ taxi: 'std:transporte' });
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
