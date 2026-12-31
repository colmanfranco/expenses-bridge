import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProxy } from '../../server/handler.ts';
import { isoToMs } from '../../shared/clock.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

const ENV = {
  TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345',
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

const T0 = isoToMs('2026-12-31T10:00:00.000Z');

type Call = { url: string; init: RequestInit | undefined };

const loginBody = {
  Response: [
    { Token: { token: 'SESSION-FAKE-333' } },
    { UserPerson: { id: 42, session_timeout: 604800 } },
  ],
};

// Routes the stub by URL and method: POST to session-registry-installation is a login, a GET of
// /registry? is a read, a PUT of /registry-entry/ is a write.
function upstream() {
  const calls: Call[] = [];
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    await Promise.resolve();
    if (init?.method === 'POST' && url.includes('session-registry-installation')) {
      return new Response(JSON.stringify(loginBody), { status: 200 });
    }
    if (init?.method === 'PUT' && url.includes('/registry-entry/')) {
      return new Response(JSON.stringify({ Response: [{ Id: { id: 1 } }] }), { status: 200 });
    }
    if (init?.method === 'GET' && url.includes('/registry?')) {
      return new Response(JSON.stringify({ Response: [{ Registry: syntheticRegistry }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 500 });
  }) as typeof fetch;
  return {
    calls,
    stub,
    puts: () => calls.filter((call) => call.init?.method === 'PUT'),
    reads: () => calls.filter((call) => call.init?.method === 'GET'),
  };
}

function setup() {
  const up = upstream();
  let t = T0;
  const proxy = createProxy({ env: ENV, fetch: up.stub, now: () => t });
  return {
    ...up,
    advance: (ms: number) => {
      t += ms;
    },
    get: () => proxy.handle(new Request('http://localhost/api/tricount?token=tSYNTH12345')),
    post: (body: unknown) =>
      proxy.handle(
        new Request('http://localhost/api/tricount', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      ),
  };
}

const write = (entryId: string, category: string, categoryCustom = '') => ({
  token: 'tSYNTH12345',
  entryId,
  category,
  categoryCustom,
});

describe('category write (tracer)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes one category-only PUT and answers { ok: true }', async () => {
    const s = setup();
    const response = await s.post(write('e-12', 'GROCERIES'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    expect(s.puts()).toHaveLength(1);
    const put = s.puts()[0];
    expect(put?.url.endsWith('/v1/user/42/registry/1/registry-entry/112')).toBe(true);
    expect(Object.keys(JSON.parse(String(put?.init?.body))).sort()).toEqual([
      'category',
      'category_custom',
    ]);
  });

  it('shows the new category in a GET inside the cache window without another registry read', async () => {
    const s = setup();
    await s.get();
    expect(s.reads()).toHaveLength(1);
    await s.post(write('e-12', 'GROCERIES'));
    s.advance(1_000);
    const snapshot = await (await s.get()).json();
    const entry = snapshot.entries.find((e: { id: string }) => e.id === 'e-12');
    expect(entry.category).toBe('GROCERIES');
    expect(s.reads()).toHaveLength(1);
  });
});
