import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type BulkResult, bulkTiming } from '../../data/bulkWrite.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp, TOKEN } from '../../test-utils/tricountApi.tsx';
import { CategoryWritesProvider, useCategoryWrites } from './CategoryWrites.tsx';

// WR-04: leaving the tricount ends the paced bulk run that belongs to it.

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
function Starter({ onDone, times = 1 }: { onDone(result: BulkResult): void; times?: number }) {
  const { startBulk } = useCategoryWrites();
  const start = () =>
    startBulk({
      title: 'Push',
      plan: (snapshot) =>
        snapshot.entries.map((item) => ({
          entryId: item.id,
          category: 'ENTERTAINMENT',
          categoryCustom: '',
        })),
      onDone,
    });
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

describe('bulk run lifetime (WR-04)', () => {
  it('sends no further write after Volver, and keeps the local tags of the push', async () => {
    const user = userEvent.setup();
    useTagsStore.setState({
      byToken: {
        [TOKEN]: {
          customCategories: [],
          nameRules: { lorem: 'std:ocio' },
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

    await user.click(screen.getAllByRole('button', { name: 'Volver' })[0] as HTMLElement);
    release();
    await settle();

    expect(api.puts).toHaveLength(1);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'std:ocio' });
  });

  it('does not report the run to onDone once the provider has unmounted', async () => {
    const api = installTricountApi({ snapshot: lorems });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['snapshot', TOKEN], lorems);
    const onDone = vi.fn((_result: BulkResult) => {});
    const release = holdFirstGap();

    const tree = (withProvider: boolean) => (
      <QueryClientProvider client={client}>
        {withProvider && (
          <CategoryWritesProvider token={TOKEN}>
            <Starter onDone={onDone} />
          </CategoryWritesProvider>
        )}
      </QueryClientProvider>
    );
    const view = render(tree(true));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));

    view.rerender(tree(false));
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

  it('writes nothing when the sheet is closed while the run was still waiting to start', async () => {
    const api = installTricountApi({ snapshot: lorems });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['snapshot', TOKEN], lorems);
    vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
    // A refetch of this tricount is in flight, so the run has to wait for it to be cancelled.
    const refetch = client.fetchQuery({
      queryKey: ['snapshot', TOKEN],
      staleTime: 0,
      queryFn: () => new Promise<Snapshot>(() => {}),
    });
    refetch.catch(() => {});
    const onDone = vi.fn((_result: BulkResult) => {});

    render(
      <QueryClientProvider client={client}>
        <CategoryWritesProvider token={TOKEN}>
          <Starter onDone={onDone} />
        </CategoryWritesProvider>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Go' }));
    await user.click(
      within(screen.getByRole('dialog')).getAllByRole('button', {
        name: 'Cerrar',
      })[0] as HTMLElement,
    );
    await settle();

    expect(api.puts).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });
});
