import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type BulkResult, bulkTiming } from '../../data/bulkWrite.ts';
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

// The push of the tags kept on this device, run through the real screen: the first write lands and
// the gap before the second never ends until `release` runs.
async function startPush() {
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
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({ lorem: 'std:ocio' });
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
