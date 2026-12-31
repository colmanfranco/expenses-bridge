import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import syntheticSnapshot from '../../tests/fixtures/synthetic-snapshot.json';
import { toTricount } from '../domain/tricountCategory.ts';
import { useAppStore } from '../state/appStore.ts';
import { installTricountApi, renderApp, TOKEN } from '../test-utils/tricountApi.tsx';
import { fetchSnapshot } from './fetchSnapshot.ts';
import { postCategoryWrite } from './writeCategory.ts';

const snapshot: Snapshot = snapshotSchema.parse(syntheticSnapshot);

describe('category write through the real proxy over an in-memory Tricount', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ activeToken: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('writes one category-only PUT and the next read returns it without a second registry read', async () => {
    const api = installTricountApi({ snapshot });

    await postCategoryWrite(TOKEN, { entryId: 'e-12', ...toTricount('std:hogar', 'Hogar') });

    expect(api.puts).toEqual([
      { entryId: 'e-12', category: 'RENT_AND_UTILITIES', categoryCustom: '' },
    ]);
    const read = await fetchSnapshot(TOKEN);
    const written = read.entries.find((entry) => entry.id === 'e-12');
    expect(written?.category).toBe('RENT_AND_UTILITIES');
    expect(written?.categoryCustom).toBe('');
    const registryReads = api.upstreamCalls().filter((call) => call.method === 'GET');
    expect(registryReads).toHaveLength(1);
  });

  it('renders the seeded list through renderApp', async () => {
    const user = userEvent.setup();
    installTricountApi({ snapshot });
    renderApp(snapshot);

    // The list opens on Por mes; the full list shows each expense row.
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));
    expect(await screen.findByText('Café')).toBeInTheDocument();
  });
});
