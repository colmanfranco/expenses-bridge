import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { formatEur } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

const entry = (
  id: string,
  description: string,
  date: string,
  value: string,
  category = 'UNCATEGORIZED',
): Snapshot['entries'][number] => ({
  id,
  date,
  description,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid: 'mem-a',
  category,
  categoryCustom: '',
});

const snapshotOf = (entries: Snapshot['entries']): Snapshot => ({
  ...snapshot,
  entries,
  diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
});

// jest-dom collapses whitespace runs, the non-breaking spaces of es-ES included.
const ws = (text: string) => text.replace(/\s+/g, ' ');

// The note is the Resumen button with the review label; Gastos is unmounted while Resumen shows.
const note = () => screen.queryByRole('button', { name: es.reviewLabel });

async function openResumen(user: ReturnType<typeof userEvent.setup>, seed: Snapshot) {
  vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  const api = installTricountApi({ snapshot: seed });
  renderApp(seed);
  await user.click(await screen.findByRole('radio', { name: 'Resumen' }));
  return api;
}

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Resumen suggestion note (tracer: D-09, EXP-05 deferred)', () => {
  // Mercadona: one stored GROCERIES expense and one untagged (its suggestion comes from the history);
  // Taxi: one untagged expense (keyword suggestion).
  const seed = () =>
    snapshotOf([
      entry('m-1', 'Mercadona', '2026-12-05 10:00:00.000000', '-10.00', 'GROCERIES'),
      entry('m-3', 'Mercadona', '2026-12-03 10:00:00.000000', '-10.00'),
      entry('t-1', 'Taxi', '2026-12-02 10:00:00.000000', '-25.00'),
    ]);

  it('shows the suggested amount, opens the shared review and updates after a confirm', async () => {
    const user = userEvent.setup();
    const api = await openResumen(user, seed());

    expect(ws(note()?.textContent ?? '')).toBe(
      ws(`${es.suggestionNote(formatEur(3500))}${es.reviewAction}`),
    );

    await user.click(note() as HTMLElement);
    const dialog = screen.getByRole('dialog', { name: es.reviewTitle });
    // Leave Taxi pending: only Mercadona is written.
    await user.click(within(dialog).getByRole('checkbox', { name: /Taxi/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));

    await waitFor(() => expect(api.puts.map((put) => put.entryId)).toEqual(['m-3']));
    expect(api.puts[0]).toMatchObject({ category: 'GROCERIES', categoryCustom: '' });
    await waitFor(() =>
      expect(ws(note()?.textContent ?? '')).toBe(
        ws(`${es.suggestionNote(formatEur(2500))}${es.reviewAction}`),
      ),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows no note once every suggestion is confirmed', async () => {
    const user = userEvent.setup();
    const api = await openResumen(
      user,
      snapshotOf([
        seed().entries[0] as Snapshot['entries'][number],
        seed().entries[1] as Snapshot['entries'][number],
      ]),
    );

    await user.click(note() as HTMLElement);
    await user.click(
      within(screen.getByRole('dialog', { name: es.reviewTitle })).getByRole('button', {
        name: 'Confirmar seleccionadas',
      }),
    );

    await waitFor(() => expect(api.puts.map((put) => put.entryId)).toEqual(['m-3']));
    await waitFor(() => expect(note()).toBeNull());
  });

  it('shows no note when nothing is a suggestion', async () => {
    const user = userEvent.setup();
    await openResumen(
      user,
      snapshotOf([
        entry('m-1', 'Mercadona', '2026-12-05 10:00:00.000000', '-10.00', 'GROCERIES'),
        entry('l-1', 'Lorem', '2026-12-02 10:00:00.000000', '-5.00'),
      ]),
    );

    expect(screen.getByRole('heading', { name: es.monthlyTitle })).toBeInTheDocument();
    expect(note()).toBeNull();
  });
});
