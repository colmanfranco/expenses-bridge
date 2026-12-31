import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { postCategoryWrite } from '../../data/writeCategory.ts';
import type { TagsData } from '../../domain/tags.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';

const TOKEN = 'tSYNTH12345';
const MASCOTAS = 'cus:00000000-0000-4000-8000-000000000001';

beforeEach(() => {
  // The real wait between bulk writes is 1.5 s; the tests skip it.
  vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const base = snapshotSchema.parse(syntheticSnapshot);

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

function snapshotOf(entries: Snapshot['entries']): Snapshot {
  return {
    ...base,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  };
}

// Invented names that never match a keyword suggestion (02-07). 'Lorem' has two expenses, 'Ipsum' is
// tagged by an exception, 'Dolor' by a rule to a custom category, 'Sit' already has a Tricount category.
const seed = snapshotOf([
  entry('e1', 'Lorem', '2026-12-02'),
  entry('e2', 'lorém ', '2026-11-15'),
  entry('e3', 'Ipsum', '2026-12-01'),
  entry('e4', 'Dolor', '2026-12-03'),
  entry('e5', 'Sit', '2026-12-04', 'GROCERIES'),
  entry('e6', 'Amet', '2026-12-05'),
]);

const legacy: TagsData = {
  customCategories: [{ id: MASCOTAS, label: 'Mascotas', color: 'teal' }],
  nameRules: { lorem: 'FOOD_AND_DRINK', dolor: MASCOTAS, sit: 'RENT_AND_UTILITIES' },
  exceptions: { e3: 'ENTERTAINMENT' },
  excluded: [],
};

function seedTags(tags: TagsData) {
  useTagsStore.setState({ byToken: { [TOKEN]: tags } });
}

const banner = () => screen.queryByRole('region', { name: /aún no están en Tricount/ });

describe('PushPreview tracer (D-06)', () => {
  it('previews the push, writes the confirmed tags once and clears the local rules and exceptions', async () => {
    const user = userEvent.setup();
    seedTags(legacy);
    const api = installTricountApi({ snapshot: seed });
    renderApp(seed);

    const region = await screen.findByRole('region', { name: /aún no están en Tricount/ });
    expect(within(region).getByText('4 gastos se escribirán')).toBeInTheDocument();

    await user.click(within(region).getByRole('button', { name: 'Revisar y escribir' }));
    const dialog = screen.getByRole('dialog', { name: 'Escribir categorías en Tricount' });
    expect(within(dialog).getByText('4 gastos se escribirán')).toBeInTheDocument();
    const lines = within(dialog)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(lines).toEqual(['FOOD_AND_DRINK2', 'ENTERTAINMENT1', 'Mascotas1']);
    // Nothing is sent before the confirmation.
    expect(api.puts).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Escribir en Tricount' }));
    expect(await screen.findByText('4 guardados')).toBeInTheDocument();

    expect([...api.puts].sort((a, b) => a.entryId.localeCompare(b.entryId))).toEqual([
      { entryId: 'e1', category: 'FOOD_AND_DRINK', categoryCustom: '' },
      { entryId: 'e2', category: 'FOOD_AND_DRINK', categoryCustom: '' },
      { entryId: 'e3', category: 'ENTERTAINMENT', categoryCustom: '' },
      { entryId: 'e4', category: 'OTHER', categoryCustom: 'Mascotas' },
    ]);

    // After a clean run the rules and exceptions are gone; the custom category stays (STOR-01).
    await waitFor(() => {
      const stored = useTagsStore.getState().byToken[TOKEN];
      expect(stored?.nameRules).toEqual({});
      expect(stored?.exceptions).toEqual({});
      expect(stored?.customCategories).toEqual(legacy.customCategories);
    });
    const buttons = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Cerrar' });
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(banner()).toBeNull();
  });
});

// Holds every write POST until `release` is called, so a test can close the sheet mid-request.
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

const closeProgress = async (user: ReturnType<typeof userEvent.setup>) => {
  const buttons = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Cerrar' });
  await user.click(buttons[buttons.length - 1] as HTMLElement);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

describe('PushPreview failure, stop, cancel and decline (D-06, D-17, T-02.1-22)', () => {
  // Three expenses of one name, all waiting for the rule's category.
  const lorems = snapshotOf([
    entry('x-1', 'Lorem', '2026-12-03'),
    entry('x-2', 'Lorem', '2026-12-02'),
    entry('x-3', 'Lorem', '2026-12-01'),
  ]);
  const rule = (categoryId: string): TagsData => ({
    customCategories: [],
    nameRules: { lorem: categoryId },
    exceptions: {},
    excluded: [],
  });

  async function openPreview(user: ReturnType<typeof userEvent.setup>) {
    const region = await screen.findByRole('region', { name: /aún no están en Tricount/ });
    await user.click(within(region).getByRole('button', { name: 'Revisar y escribir' }));
    return screen.getByRole('dialog', { name: 'Escribir categorías en Tricount' });
  }

  const confirm = (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) =>
    user.click(within(dialog).getByRole('button', { name: 'Escribir en Tricount' }));

  it('keeps the local tags after a failed write, and Reintentar sends only that expense and then clears them', async () => {
    const user = userEvent.setup();
    seedTags(rule('ENTERTAINMENT'));
    const api = installTricountApi({ snapshot: lorems });
    renderApp(lorems);
    // The second request fails and the third one lands.
    let gaps = 0;
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
      gaps += 1;
      if (gaps === 1) api.failPuts(503);
      else api.succeedPuts();
    });
    await confirm(user, await openPreview(user));

    expect(await screen.findByText('2 guardados, 1 falló')).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-3']);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'ENTERTAINMENT' });

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('1 guardado')).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-3', 'x-2']);
    await waitFor(() => expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({}));
    await closeProgress(user);
    expect(banner()).toBeNull();
  });

  it('Reintentar with nothing left to write completes the push', async () => {
    const user = userEvent.setup();
    seedTags(rule('ENTERTAINMENT'));
    const api = installTricountApi({ snapshot: lorems });
    renderApp(lorems);
    let gaps = 0;
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
      gaps += 1;
      if (gaps === 1) api.failPuts(503);
      else api.succeedPuts();
    });
    await confirm(user, await openPreview(user));
    expect(await screen.findByText('2 guardados, 1 falló')).toBeInTheDocument();
    // The partner categorizes the expense that failed, in Tricount itself.
    await postCategoryWrite(TOKEN, { entryId: 'x-2', category: 'GROCERIES', categoryCustom: '' });

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(banner()).toBeNull();
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-3', 'x-2']);
    expect(api.puts[2]).toEqual({ entryId: 'x-2', category: 'GROCERIES', categoryCustom: '' });
  });

  it('keeps the local tags when Tricount asks for a pause, and the banner counts only what is still missing', async () => {
    const user = userEvent.setup();
    seedTags(rule('ENTERTAINMENT'));
    const api = installTricountApi({ snapshot: lorems });
    renderApp(lorems);
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
      api.failPuts(429);
    });
    await confirm(user, await openPreview(user));

    expect(
      await screen.findByText(
        'Tricount pidió una pausa. 1 guardado; vuelve a intentarlo en unos minutos.',
      ),
    ).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1']);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'ENTERTAINMENT' });
    await closeProgress(user);

    // The banner plans from the refreshed data: the written expense is no longer counted.
    const region = await screen.findByRole('region', { name: /aún no están en Tricount/ });
    await waitFor(() => expect(within(region).getByText('2 gastos se escribirán')).toBeVisible());
  });

  it('keeps the local tags when the run is stopped mid-run with Detener', async () => {
    const user = userEvent.setup();
    seedTags(rule('ENTERTAINMENT'));
    const api = installTricountApi({ snapshot: lorems });
    renderApp(lorems);
    const release = holdWrites();
    await confirm(user, await openPreview(user));
    expect(await screen.findByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Guardando 1 de 3…',
    );

    await user.click(screen.getByRole('button', { name: 'Detener' }));
    release();
    expect(await screen.findByText('Se ha guardado 1. El resto no se ha cambiado.')).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: 'Cerrar' })[1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(api.puts).toHaveLength(1);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'ENTERTAINMENT' });
    expect(banner()).not.toBeNull();
  });

  it('sends nothing and keeps the banner and the tags on Ahora no', async () => {
    const user = userEvent.setup();
    seedTags(rule('ENTERTAINMENT'));
    const api = installTricountApi({ snapshot: lorems });
    renderApp(lorems);
    const dialog = await openPreview(user);
    await user.click(within(dialog).getByRole('button', { name: 'Ahora no' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.puts).toEqual([]);
    expect(api.upstreamCalls().filter((call) => call.method === 'PUT')).toEqual([]);
    expect(banner()).not.toBeNull();
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'ENTERTAINMENT' });
  });

  it('says one expense in the singular and writes it', async () => {
    const user = userEvent.setup();
    seedTags(rule('ENTERTAINMENT'));
    const one = snapshotOf([entry('x-1', 'Lorem', '2026-12-03')]);
    const api = installTricountApi({ snapshot: one });
    renderApp(one);
    const dialog = await openPreview(user);
    expect(within(dialog).getAllByText('1 gasto se escribirá')).toHaveLength(1);
    await confirm(user, dialog);

    expect(await screen.findByText('1 guardado')).toBeInTheDocument();
    expect(api.puts).toEqual([{ entryId: 'x-1', category: 'ENTERTAINMENT', categoryCustom: '' }]);
  });

  it('with nothing to write says so, and confirming sends nothing and clears the local rules', async () => {
    const user = userEvent.setup();
    // The only expense of the name already has a Tricount category, so the rule has nothing to write.
    const done = snapshotOf([entry('x-1', 'Lorem', '2026-12-03', 'GROCERIES')]);
    seedTags({ ...rule('ENTERTAINMENT'), customCategories: legacy.customCategories });
    const api = installTricountApi({ snapshot: done });
    renderApp(done);
    const dialog = await openPreview(user);
    expect(
      within(dialog).getByText(
        'Ningún gasto necesita escribirse. Se borrarán las categorías guardadas solo en este dispositivo.',
      ),
    ).toBeInTheDocument();
    await confirm(user, dialog);

    await waitFor(() => expect(banner()).toBeNull());
    expect(api.puts).toEqual([]);
    const stored = useTagsStore.getState().byToken[TOKEN];
    expect(stored?.nameRules).toEqual({});
    expect(stored?.customCategories).toEqual(legacy.customCategories);
  });
});
