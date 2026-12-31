import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import syntheticSnapshot from '../../tests/fixtures/synthetic-snapshot.json';
import { toTricount } from '../domain/tricountCategory.ts';
import { useAppStore } from '../state/appStore.ts';
import { installTricountApi, renderApp, TOKEN } from '../test-utils/tricountApi.tsx';
import { ApiError, fetchSnapshot } from './fetchSnapshot.ts';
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

  describe('refusals and failures (D-18)', () => {
    const write = { entryId: 'e-12', ...toTricount('std:hogar', 'Hogar') };

    // Rejects with an ApiError of that code and leaves localStorage exactly as it was.
    async function expectRejection(code: string) {
      const before = Object.keys(localStorage).sort();
      const error = await postCategoryWrite(TOKEN, write).then(
        () => null,
        (reason: unknown) => reason,
      );
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe(code);
      expect(Object.keys(localStorage).sort()).toEqual(before);
    }

    it('never sends a write the shared schema refuses', async () => {
      const api = installTricountApi({ snapshot });
      const browserFetch = vi.fn(globalThis.fetch);
      vi.stubGlobal('fetch', browserFetch);

      const error = await postCategoryWrite(TOKEN, { ...write, entryId: '' }).then(
        () => null,
        (reason: unknown) => reason,
      );

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe('INVALID_REQUEST');
      expect(browserFetch).not.toHaveBeenCalled();
      expect(api.upstreamCalls()).toEqual([]);
    });

    it('rejects with UPSTREAM_UNAVAILABLE when Tricount answers 503, after one PUT', async () => {
      const api = installTricountApi({ snapshot });
      api.failPuts(503);

      await expectRejection('UPSTREAM_UNAVAILABLE');

      expect(api.puts).toEqual([]);
      expect(api.upstreamCalls().filter((call) => call.method === 'PUT')).toHaveLength(1);
    });

    it('rejects with UPSTREAM_RATE_LIMITED when Tricount answers 429, after one PUT and no retry', async () => {
      const api = installTricountApi({ snapshot });
      api.failPuts(429);

      await expectRejection('UPSTREAM_RATE_LIMITED');

      expect(api.puts).toEqual([]);
      expect(api.upstreamCalls().filter((call) => call.method === 'PUT')).toHaveLength(1);
    });

    it('rejects with NETWORK_ERROR at once when the browser is offline, with no upstream call', async () => {
      const api = installTricountApi({ snapshot });
      api.failPuts('network');

      await expectRejection('NETWORK_ERROR');

      expect(api.upstreamCalls()).toEqual([]);
    });

    it('rejects with INVALID_RESPONSE when a 200 body is not { ok: true }', async () => {
      vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));

      await expectRejection('INVALID_RESPONSE');
    });

    it('succeeds again once Tricount stops failing, with a fresh call from the caller', async () => {
      const api = installTricountApi({ snapshot });
      api.failPuts(503);
      await expectRejection('UPSTREAM_UNAVAILABLE');

      api.succeedPuts();
      await postCategoryWrite(TOKEN, write);

      expect(api.puts).toEqual([
        { entryId: 'e-12', category: 'RENT_AND_UTILITIES', categoryCustom: '' },
      ]);
    });
  });
});
