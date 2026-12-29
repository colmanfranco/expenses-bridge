import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProxy } from '../server/handler.ts';
import syntheticRegistry from '../tests/fixtures/synthetic-registry.json';
import { App } from './App.tsx';

const ENV = {
  TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345',
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

describe('paste box to proxy to UI', () => {
  let upstreamCalls: number;

  beforeEach(() => {
    upstreamCalls = 0;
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
      return proxy.handle(new Request(new URL(String(input), 'http://localhost')));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function renderApp() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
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
    expect(screen.getByText('12 movimientos')).toBeInTheDocument();
    expect(upstreamCalls).toBe(2);
  });
});
