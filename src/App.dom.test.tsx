import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProxy } from '../server/handler.ts';
import { nowMs, toIsoInstant } from '../shared/clock.ts';
import syntheticRegistry from '../tests/fixtures/synthetic-registry.json';
import syntheticSnapshot from '../tests/fixtures/synthetic-snapshot.json';
import { App } from './App.tsx';
import { useAppStore } from './state/appStore.ts';

const ENV = {
  TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345',
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

const TOKEN = 'tSYNTH12345';

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Seeds what a previous successful load leaves behind, then rehydrates the store from it.
function seedRemembered(token = TOKEN, snapshot: unknown = syntheticSnapshot) {
  localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: token }, version: 1 }));
  localStorage.setItem(
    `eb:snap:${token}`,
    JSON.stringify({ v: 1, data: { savedAtMs: nowMs(), snapshot } }),
  );
  void useAppStore.persist.rehydrate();
}

describe('paste box to proxy to UI', () => {
  let upstreamCalls: number;
  let browserFetchCalls: number;
  // When set, replaces the in-process proxy as the browser's fetch.
  let browserFetchOverride: ((input: RequestInfo | URL) => Promise<Response>) | null;

  beforeEach(() => {
    upstreamCalls = 0;
    browserFetchCalls = 0;
    browserFetchOverride = null;
    localStorage.clear();
    useAppStore.setState({ activeToken: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    // Upstream is always a stub: jsdom's AbortSignal is not Node's, so a real fetch would reject it.
    const upstreamStub = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      upstreamCalls += 1;
      const method = init?.method ?? 'GET';
      if (method === 'POST') {
        return json({
          Response: [
            { Token: { token: 'SESSION-FAKE-333' } },
            { UserPerson: { id: 42, session_timeout: 604800 } },
          ],
        });
      }
      return json({ Response: [{ Registry: syntheticRegistry }] });
    }) as typeof fetch;

    const proxy = createProxy({ env: ENV, fetch: upstreamStub });
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      browserFetchCalls += 1;
      if (browserFetchOverride) return browserFetchOverride(input);
      return proxy.handle(new Request(new URL(String(input), 'http://localhost')));
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // Plain text instead of a Testing Library element error keeps a failing report single-line.
  function alertText(): string {
    return screen.queryByRole('alert')?.textContent ?? '';
  }

  function renderApp() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    );
  }

  it('(a) loads the allowlisted tricount and shows its title and entry count', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.type(
      screen.getByLabelText('Pega el enlace de tu Tricount'),
      'https://tricount.com/tSYNTH12345',
    );
    await user.click(screen.getByRole('button', { name: 'Cargar' }));

    expect(await screen.findByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    // 12 entries upstream, one INACTIVE hidden: 11 rows are listed and counted in the header.
    expect(screen.getByText('11 movimientos')).toBeInTheDocument();
    expect(screen.getByText(/^Total gastado 930,50\s€$/)).toBeInTheDocument();
    expect(screen.getByText('1 ingreso excluido')).toBeInTheDocument();
    // The list opens on Por mes; the sort control belongs to the full list.
    await user.click(screen.getByRole('radio', { name: 'Todos' }));
    expect(screen.getByRole('radio', { name: 'Importe' })).toBeInTheDocument();
    expect(upstreamCalls).toBe(2);
  });

  it('opens the Categorías screen from the header with the usage of every category', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.type(
      screen.getByLabelText('Pega el enlace de tu Tricount'),
      'https://tricount.com/tSYNTH12345',
    );
    await user.click(screen.getByRole('button', { name: 'Cargar' }));
    await screen.findByRole('heading', { name: 'Casa (sintético)' });

    await user.click(screen.getByRole('button', { name: 'Categorías' }));
    const dialog = await screen.findByRole('dialog', { name: 'Categorías' });
    for (const label of ['Transporte', 'Otros']) {
      expect(within(dialog).getByText(label)).toBeInTheDocument();
    }
    // The synthetic GROCERIES entry is locked to Supermercado by Tricount.
    const grocery = within(dialog).getByText('Supermercado').closest('li');
    expect(grocery).toHaveTextContent('1 movimiento');

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog', { name: 'Categorías' })).not.toBeInTheDocument();
  });

  it('(b) tells the user a token outside the allowlist is not authorized, without calling upstream', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), 'tOTHER99999');
    await user.click(screen.getByRole('button', { name: 'Cargar' }));

    await vi.waitFor(() => expect(alertText()).toContain('TRICOUNT_ALLOWED_TOKENS'));
    expect(upstreamCalls).toBe(0);
  });

  it('(c) tells the user a malformed link is not a Tricount link, without any request', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), 'hola');
    await user.click(screen.getByRole('button', { name: 'Cargar' }));

    await vi.waitFor(() => expect(alertText()).toContain('Ese enlace no parece de Tricount'));
    expect(browserFetchCalls).toBe(0);
  });

  it('(d) shows the remembered tricount at once and swaps in fresh data quietly', async () => {
    seedRemembered();
    const pending = deferred<Response>();
    browserFetchOverride = () => pending.promise;
    renderApp();

    expect(screen.getByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Pega el enlace de tu Tricount')).not.toBeInTheDocument();

    pending.resolve(
      json({
        ...syntheticSnapshot,
        registry: { ...syntheticSnapshot.registry, title: 'Casa (actualizado)' },
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Casa (actualizado)' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Pega el enlace de tu Tricount')).not.toBeInTheDocument();
    expect(localStorage.getItem(`eb:snap:${TOKEN}`)).toContain('Casa (actualizado)');
  });

  it('(e) remembers a token after a successful load and reopens without the paste box', async () => {
    const user = userEvent.setup();
    const first = renderApp();
    await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), TOKEN);
    await user.click(screen.getByRole('button', { name: 'Cargar' }));
    await screen.findByRole('heading', { name: 'Casa (sintético)' });

    expect(localStorage.getItem('eb:app')).toContain(TOKEN);
    expect(localStorage.getItem(`eb:snap:${TOKEN}`)).not.toBeNull();

    first.unmount();
    browserFetchOverride = () => deferred<Response>().promise;
    renderApp();
    expect(screen.getByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Pega el enlace de tu Tricount')).not.toBeInTheDocument();
  });

  it('(f) never remembers a token the proxy rejects', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), 'tOTHER99999');
    await user.click(screen.getByRole('button', { name: 'Cargar' }));
    await vi.waitFor(() => expect(alertText()).toContain('TRICOUNT_ALLOWED_TOKENS'));

    expect(useAppStore.getState().activeToken).toBeNull();
    expect(localStorage.getItem('eb:snap:tOTHER99999')).toBeNull();
  });

  it('(g) stores no Tricount credential in localStorage', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), TOKEN);
    await user.click(screen.getByRole('button', { name: 'Cargar' }));
    await screen.findByRole('heading', { name: 'Casa (sintético)' });

    expect(localStorage.length).toBeGreaterThan(0);
    for (let i = 0; i < localStorage.length; i += 1) {
      const value = localStorage.getItem(localStorage.key(i) as string) ?? '';
      expect(value).not.toContain('APPID-FAKE-111');
      expect(value).not.toContain('DEVICE-FAKE-222');
      expect(value).not.toContain('SESSION-FAKE-333');
    }
  });

  it.each([
    ['text that is not a token', 'not a token'],
    ['a too short token', 'tABC'],
    ['a number', 42],
  ])(
    'drops a remembered token that is %s and opens on the paste box without a request',
    async (_label, bad) => {
      localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: bad }, version: 1 }));
      await useAppStore.persist.rehydrate();
      renderApp();

      expect(useAppStore.getState().activeToken).toBeNull();
      expect(screen.getByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
      expect(browserFetchCalls).toBe(0);
    },
  );

  describe('when browser storage misbehaves', () => {
    it('still loads a remembered token held in memory when storage is blocked', async () => {
      useAppStore.setState({ activeToken: TOKEN });
      vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
      renderApp();

      expect(await screen.findByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    });

    it('shows the paste box and loads a pasted link when storage is blocked from the start', async () => {
      const user = userEvent.setup();
      vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
      renderApp();

      await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), TOKEN);
      await user.click(screen.getByRole('button', { name: 'Cargar' }));

      expect(await screen.findByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    });

    it('shows the expenses when storage is full and Cambiar still leaves the tricount', async () => {
      const user = userEvent.setup();
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      renderApp();

      await user.type(screen.getByLabelText('Pega el enlace de tu Tricount'), TOKEN);
      await user.click(screen.getByRole('button', { name: 'Cargar' }));

      expect(await screen.findByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
      expect(alertText()).not.toContain('error inesperado');

      await user.click(screen.getByRole('button', { name: 'Cambiar' }));
      expect(await screen.findByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
    });
  });

  it('rehydrates empty storage on the first visit and opens on the paste box without a request', async () => {
    await expect(useAppStore.persist.rehydrate()).resolves.not.toThrow();
    renderApp();

    expect(useAppStore.getState().activeToken).toBeNull();
    expect(screen.getByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
    expect(browserFetchCalls).toBe(0);
  });

  it('does not write the snapshot or remember the token when the load finishes after the tricount was left', async () => {
    const user = userEvent.setup();
    seedRemembered();
    const pending = deferred<Response>();
    browserFetchOverride = () => pending.promise;
    renderApp();

    await user.click(await screen.findByRole('button', { name: 'Cambiar' }));
    expect(await screen.findByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
    // Crash recovery (D-24) deletes the stored snapshot the same way while the refresh is in flight.
    localStorage.removeItem(`eb:snap:${TOKEN}`);

    pending.resolve(json(syntheticSnapshot));
    await vi.waitFor(() => expect(browserFetchCalls).toBe(1));
    await new Promise((done) => setTimeout(done, 20));

    expect(localStorage.getItem(`eb:snap:${TOKEN}`)).toBeNull();
    expect(useAppStore.getState().activeToken).toBeNull();
  });

  describe('when Tricount fails', () => {
    function errorResponse(status: number, code: string): Response {
      return new Response(JSON.stringify({ error: { code } }), { status });
    }

    function twoHoursAgoSnapshot() {
      return {
        ...syntheticSnapshot,
        fetchedAt: toIsoInstant(nowMs() - 2 * 3_600_000),
      };
    }

    it('keeps cached data and explains a 429 with the data age, without retrying', async () => {
      seedRemembered(TOKEN, twoHoursAgoSnapshot());
      browserFetchOverride = async () => errorResponse(429, 'UPSTREAM_RATE_LIMITED');
      renderApp();

      await vi.waitFor(() => expect(alertText()).toContain('No se pudo actualizar'));
      expect(alertText()).toContain('Tricount está limitando');
      expect(alertText()).toContain('Mostrando datos de hace 2 h');
      expect(screen.getByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();

      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(browserFetchCalls).toBe(1);
    });

    it('names TRICOUNT_USER_AGENT when Tricount rejects the app version', async () => {
      seedRemembered(TOKEN, twoHoursAgoSnapshot());
      browserFetchOverride = async () => errorResponse(502, 'UPSTREAM_CLIENT_OUTDATED');
      renderApp();

      await vi.waitFor(() => expect(alertText()).toContain('TRICOUNT_USER_AGENT'));
    });

    it('replaces the data with the message and a retry button when nothing is saved', async () => {
      const user = userEvent.setup();
      localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: TOKEN }, version: 1 }));
      void useAppStore.persist.rehydrate();
      browserFetchOverride = async () => errorResponse(503, 'UPSTREAM_UNAVAILABLE');
      renderApp();

      await vi.waitFor(() => expect(alertText()).toContain('No se pudieron cargar los gastos'));
      expect(screen.queryByLabelText('Pega el enlace de tu Tricount')).not.toBeInTheDocument();
      expect(browserFetchCalls).toBe(1);

      await user.click(screen.getByRole('button', { name: 'Actualizar' }));
      await vi.waitFor(() => expect(browserFetchCalls).toBe(2));
    });

    it('lets the user leave a remembered tricount that cannot load, keeping stored snapshots', async () => {
      const user = userEvent.setup();
      localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: TOKEN }, version: 1 }));
      localStorage.setItem('eb:snap:tKEEP123456', 'keep-me');
      void useAppStore.persist.rehydrate();
      browserFetchOverride = async () => errorResponse(403, 'TOKEN_NOT_ALLOWED');
      renderApp();

      await vi.waitFor(() => expect(alertText()).toContain('No se pudieron cargar los gastos'));
      expect(alertText()).toContain('TRICOUNT_ALLOWED_TOKENS');
      const retry = screen.getByRole('button', { name: 'Actualizar' });
      expect(retry.querySelector('[aria-hidden="true"]')?.textContent).toBe('↻');

      await user.click(screen.getByRole('button', { name: 'Cambiar' }));

      expect(await screen.findByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
      expect(useAppStore.getState().activeToken).toBeNull();
      expect(browserFetchCalls).toBe(1);
      expect(localStorage.getItem('eb:snap:tKEEP123456')).toBe('keep-me');
    });

    it('shows a loading state while the remembered tricount loads for the first time', () => {
      localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: TOKEN }, version: 1 }));
      void useAppStore.persist.rehydrate();
      browserFetchOverride = () => deferred<Response>().promise;
      renderApp();

      expect(screen.getByText('Cargando gastos…')).toBeInTheDocument();
    });
  });
});
