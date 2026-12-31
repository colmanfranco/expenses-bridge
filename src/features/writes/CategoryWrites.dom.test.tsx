import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type BulkItem, type BulkResult, bulkTiming } from '../../data/bulkWrite.ts';
import { useSnapshot } from '../../data/useSnapshot.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp, TOKEN } from '../../test-utils/tricountApi.tsx';
import { CategoryWritesProvider, useCategoryWrites } from './CategoryWrites.tsx';

// WR-04: the progress modal blocks the page while a paced bulk run is in flight, so the run ends
// only by finishing or by the user's Detener.

const base = snapshotSchema.parse(syntheticSnapshot);

const entry = (id: string, date: string): Snapshot['entries'][number] => ({
  id,
  date,
  description: 'Lorem',
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value: '-10.00', currency: 'EUR' },
  payerUuid: 'mem-a',
  category: 'UNCATEGORIZED',
  categoryCustom: '',
});

const lorems: Snapshot = {
  ...base,
  entries: [entry('x-1', '2026-12-03'), entry('x-2', '2026-12-02'), entry('x-3', '2026-12-01')],
  diagnostics: { dropped: 0, totalUpstreamEntries: 3 },
};

// The first gap between writes never ends until `release` runs, so a test can leave mid-run.
function holdFirstGap(): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let gaps = 0;
  vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
    gaps += 1;
    if (gaps === 1) await gate;
  });
  return release;
}

// `times` bulk runs are started in one tap, before any of them can have awaited.
function Starter({
  onDone,
  times = 1,
  plan = (snapshot) =>
    snapshot.entries.map((item) => ({
      entryId: item.id,
      category: 'ENTERTAINMENT',
      categoryCustom: '',
    })),
}: {
  onDone(result: BulkResult): void;
  times?: number;
  plan?: (snapshot: Snapshot) => BulkItem[];
}) {
  const { startBulk } = useCategoryWrites();
  const start = () => startBulk({ title: 'Push', plan, onDone });
  return (
    <button
      type="button"
      onClick={() => {
        for (let i = 0; i < times; i += 1) start();
      }}
    >
      Go
    </button>
  );
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The push of the tags kept on this device, run through the real screen: the first write lands and
// the gap before the second never ends until `release` runs.
async function startPush() {
  const user = userEvent.setup();
  useTagsStore.setState({
    byToken: {
      [TOKEN]: {
        customCategories: [],
        nameRules: { lorem: 'ENTERTAINMENT' },
        exceptions: {},
        excluded: [],
      },
    },
  });
  const api = installTricountApi({ snapshot: lorems });
  renderApp(lorems);
  const release = holdFirstGap();

  const region = await screen.findByRole('region', { name: /aún no están en Tricount/ });
  await user.click(within(region).getByRole('button', { name: 'Revisar y escribir' }));
  await user.click(screen.getByRole('button', { name: 'Escribir en Tricount' }));
  await waitFor(() => expect(api.puts).toHaveLength(1));
  return { user, api, release };
}

describe('the progress modal blocks the run (WR-04)', () => {
  it('ignores Escape and the backdrop while it runs, and the run is not aborted', async () => {
    const { api, release } = await startPush();
    const dialog = screen.getByRole('dialog', { name: 'Escribir categorías en Tricount' });
    dialog.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);

    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
    fireEvent.click(dialog, { clientX: 5, clientY: 50 });

    expect(dialog).toHaveAttribute('open');
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
    release();
    await waitFor(() => expect(api.puts).toHaveLength(3));
    await screen.findByText('3 guardados');
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({});
  });

  it('Detener sends nothing more, shows what was saved and keeps the local tags', async () => {
    const { user, api, release } = await startPush();

    await user.click(screen.getByRole('button', { name: 'Detener' }));

    expect(await screen.findByText('Se ha guardado 1. El resto no se ha cambiado.')).toBeVisible();
    release();
    await settle();
    expect(api.puts).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    // The header's icon button and the footer's button.
    expect(screen.getAllByRole('button', { name: 'Cerrar' })).toHaveLength(2);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'ENTERTAINMENT' });
  });

  it('Reintentar after Detener writes only what is still missing', async () => {
    const { user, api, release } = await startPush();
    await user.click(screen.getByRole('button', { name: 'Detener' }));
    await screen.findByText('Se ha guardado 1. El resto no se ha cambiado.');
    release();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    await screen.findByText('2 guardados');
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-2', 'x-3']);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({});
  });

  it('does not report a stopped run to onDone', async () => {
    const api = installTricountApi({ snapshot: lorems });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['snapshot', TOKEN], lorems);
    const onDone = vi.fn((_result: BulkResult) => {});
    const release = holdFirstGap();
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={client}>
        <CategoryWritesProvider token={TOKEN}>
          <Starter onDone={onDone} />
        </CategoryWritesProvider>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Go' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Detener' }));
    await screen.findByText('Se ha guardado 1. El resto no se ha cambiado.');
    release();
    await settle();

    expect(api.puts).toHaveLength(1);
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('bulk run registration (WR-03)', () => {
  it('leaves only one loop writing when a second run starts before the first has awaited', async () => {
    const api = installTricountApi({ snapshot: lorems });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['snapshot', TOKEN], lorems);
    vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
    const onDone = vi.fn((_result: BulkResult) => {});

    render(
      <QueryClientProvider client={client}>
        <CategoryWritesProvider token={TOKEN}>
          <Starter onDone={onDone} times={2} />
        </CategoryWritesProvider>
      </QueryClientProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    await settle();

    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-2', 'x-3']);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

// Another proxy instance: every read after the first answers with the body the first read returned,
// the snapshot that instance cached before anything was written. Writes still reach the real in-memory
// proxy. Call it after installTricountApi and before rendering.
function readsFromOtherInstance(): { reads(): number } {
  const harness = globalThis.fetch;
  let reads = 0;
  let kept: string | null = null;
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if ((init?.method ?? 'GET') !== 'GET') return harness(input, init);
    reads += 1;
    if (kept === null) {
      const response = await harness(input, init);
      kept = await response.clone().text();
      return response;
    }
    return new Response(kept, { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  return { reads: () => reads };
}

describe('a confirmed write and a refresh from another proxy instance (WR-02)', () => {
  it('keeps the new category on the pill and in the stored snapshot', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot: lorems });
    const instance = readsFromOtherInstance();
    renderApp(lorems);
    await user.click(screen.getByRole('radio', { name: 'Todos' }));
    await waitFor(() => expect(instance.reads()).toBe(1));

    await user.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button'));
    await user.click(screen.getByRole('radio', { name: 'Solo este' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'ENTERTAINMENT' }),
    );
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'x-1', category: 'ENTERTAINMENT', categoryCustom: '' }]),
    );
    await waitFor(() => expect(instance.reads()).toBe(2));
    await settle();

    const first = screen.getAllByRole('listitem')[0] as HTMLElement;
    expect(
      within(first).getByRole('button', {
        name: 'ENTERTAINMENT, confirmada. Cambiar categoría de Lorem',
      }),
    ).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(`eb:snap:${TOKEN}`) as string) as {
      data: { snapshot: Snapshot };
    };
    expect(stored.data.snapshot.entries.find((item) => item.id === 'x-1')?.category).toBe(
      'ENTERTAINMENT',
    );
  });
});

// Mounts the snapshot query, as the app's screens do, so refreshes after writes reach a real observer.
function SnapshotProbe() {
  useSnapshot(TOKEN);
  return null;
}

// One tap runs every write, in order, in the same click.
function Writes({ writes }: { writes: [entryId: string, categoryId: string, label: string][] }) {
  const { writeOne } = useCategoryWrites();
  return (
    <button
      type="button"
      onClick={() => {
        for (const [entryId, categoryId, label] of writes) writeOne(entryId, categoryId, label);
      }}
    >
      Write
    </button>
  );
}

describe('Reintentar and queued writes against an older instance (WR-02)', () => {
  it('Reintentar sends only the writes that did not land', async () => {
    const user = userEvent.setup();
    useTagsStore.setState({
      byToken: {
        [TOKEN]: {
          customCategories: [],
          nameRules: { lorem: 'ENTERTAINMENT' },
          exceptions: {},
          excluded: [],
        },
      },
    });
    const api = installTricountApi({ snapshot: lorems });
    const instance = readsFromOtherInstance();
    renderApp(lorems);
    await waitFor(() => expect(instance.reads()).toBe(1));
    let gaps = 0;
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
      gaps += 1;
      if (gaps === 1) api.failPuts(503);
      else api.succeedPuts();
    });

    const region = await screen.findByRole('region', { name: /aún no están en Tricount/ });
    await user.click(within(region).getByRole('button', { name: 'Revisar y escribir' }));
    await user.click(screen.getByRole('button', { name: 'Escribir en Tricount' }));
    expect(await screen.findByText('2 guardados, 1 falló')).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-3']);

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('1 guardado')).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId)).toEqual(['x-1', 'x-3', 'x-2']);
    await waitFor(() => expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({}));
  });

  it('refreshes once after the last queued single write and never shows an older category in between', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot: lorems });
    const instance = readsFromOtherInstance();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SnapshotProbe />
        <CategoryWritesProvider token={TOKEN}>
          <Writes
            writes={[
              ['x-1', 'ENTERTAINMENT', 'ENTERTAINMENT'],
              ['x-2', 'ENTERTAINMENT', 'ENTERTAINMENT'],
            ]}
          />
        </CategoryWritesProvider>
      </QueryClientProvider>,
    );
    const key = ['snapshot', TOKEN];
    const categoryOf = (id: string) =>
      client.getQueryData<Snapshot>(key)?.entries.find((item) => item.id === id)?.category;
    await waitFor(() => expect(client.getQueryState(key)?.status).toBe('success'));
    await waitFor(() => expect(instance.reads()).toBe(1));
    const seen: (string | undefined)[] = [];
    client.getQueryCache().subscribe(() => seen.push(categoryOf('x-2')));

    await user.click(screen.getByRole('button', { name: 'Write' }));
    await waitFor(() => expect(api.puts).toHaveLength(2));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    await waitFor(() => expect(client.getQueryState(key)?.fetchStatus).toBe('idle'));
    await settle();

    expect(instance.reads()).toBe(2);
    const afterEntertainment = seen.slice(seen.indexOf('ENTERTAINMENT'));
    expect(afterEntertainment).not.toContain('UNCATEGORIZED');
    expect(categoryOf('x-1')).toBe('ENTERTAINMENT');
    expect(categoryOf('x-2')).toBe('ENTERTAINMENT');
  });
});

describe('rollback of queued single writes (WR-05)', () => {
  function renderWrites(writes: [entryId: string, categoryId: string, label: string][]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['snapshot', TOKEN], lorems);
    render(
      <QueryClientProvider client={client}>
        <CategoryWritesProvider token={TOKEN}>
          <Writes writes={writes} />
        </CategoryWritesProvider>
      </QueryClientProvider>,
    );
    const x1 = () =>
      client.getQueryData<Snapshot>(['snapshot', TOKEN])?.entries.find((item) => item.id === 'x-1');
    return { client, x1 };
  }

  it('puts back what Tricount last confirmed when every queued write to an expense fails', async () => {
    const api = installTricountApi({ snapshot: lorems });
    api.failPuts(503);
    const { client, x1 } = renderWrites([
      ['x-1', 'ENTERTAINMENT', 'ENTERTAINMENT'],
      ['x-1', 'TRANSPORT', 'TRANSPORT'],
    ]);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Write' }));
    await waitFor(() =>
      expect(api.upstreamCalls().filter((c) => c.method === 'PUT')).toHaveLength(2),
    );
    await waitFor(() => expect(client.isMutating()).toBe(0));

    expect(x1()).toMatchObject({ category: 'UNCATEGORIZED', categoryCustom: '' });
    expect(screen.getByRole('alert')).toBeVisible();
  });

  it('keeps the confirmed value when a later queued write is refused before it is sent', async () => {
    const api = installTricountApi({ snapshot: lorems });
    const { client, x1 } = renderWrites([
      ['x-1', 'ENTERTAINMENT', 'ENTERTAINMENT'],
      ['x-1', 'cus:mascotas', 'Mas\tcotas'],
    ]);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Write' }));
    await waitFor(() => expect(client.isMutating()).toBe(0));

    expect(x1()).toMatchObject({ category: 'ENTERTAINMENT', categoryCustom: '' });
    expect(api.puts).toHaveLength(1);
  });
});

describe('a run with nothing left to write (WR-06)', () => {
  it('an empty plan is a completed run', async () => {
    const api = installTricountApi({ snapshot: lorems });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['snapshot', TOKEN], lorems);
    const onDone = vi.fn((_result: BulkResult) => {});

    render(
      <QueryClientProvider client={client}>
        <CategoryWritesProvider token={TOKEN}>
          <Starter onDone={onDone} plan={() => []} />
        </CategoryWritesProvider>
      </QueryClientProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }));

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ done: 0, failed: [], stoppedBy: null });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.puts).toEqual([]);
  });
});
