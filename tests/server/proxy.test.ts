import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProxy } from '../../server/handler.ts';
import { isoToMs, toIsoInstant } from '../../shared/clock.ts';
import { snapshotSchema } from '../../shared/snapshot.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

const ENV = {
  TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345',
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

const LEAKABLE = [
  'APPID-FAKE-111',
  'DEVICE-FAKE-222',
  'SESSION-FAKE-333',
  'tSYNTH12345',
  'api.tricount.bunq.com',
];

const DAY_MS = 86_400_000;
const T0 = isoToMs('2026-12-29T10:00:00.000Z');

type Call = { url: string; init: RequestInit | undefined };
// A handler answers the nth (0-based) call of its kind: a Response, or an Error that is thrown.
type Handler = (n: number) => Response | Error;

const loginOk: Handler = () =>
  new Response(
    JSON.stringify({
      Response: [
        { Token: { token: 'SESSION-FAKE-333' } },
        { UserPerson: { id: 42, session_timeout: 604800 } },
      ],
    }),
    { status: 200 },
  );
const registryOk: Handler = () =>
  new Response(JSON.stringify({ Response: [{ Registry: syntheticRegistry }] }), { status: 200 });
const status =
  (code: number): Handler =>
  () =>
    new Response(JSON.stringify({ Error: [{ error_description: 'nope' }] }), { status: code });
const sequence =
  (...handlers: Handler[]): Handler =>
  (n) =>
    (handlers[n] ?? handlers[handlers.length - 1] ?? registryOk)(n);

function upstream(handlers: { login?: Handler; registry?: Handler } = {}) {
  const calls: Call[] = [];
  const counts = { login: 0, registry: 0 };
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    await Promise.resolve();
    // Routed by URL and method: a login is a POST to session-registry-installation, the registry a GET.
    const kind =
      init?.method === 'POST' && String(input).includes('session-registry-installation')
        ? 'login'
        : 'registry';
    const handler =
      (kind === 'login' ? handlers.login : handlers.registry) ?? loginOrRegistry(kind);
    const answer = handler(counts[kind]++);
    if (answer instanceof Error) throw answer;
    return answer;
  }) as typeof fetch;
  return { calls, counts, stub };
}

function loginOrRegistry(kind: 'login' | 'registry'): Handler {
  return kind === 'login' ? loginOk : registryOk;
}

function setup(
  handlers: { login?: Handler; registry?: Handler } = {},
  env: Record<string, string> = ENV,
) {
  const up = upstream(handlers);
  let t = T0;
  const proxy = createProxy({ env, fetch: up.stub, now: () => t });
  return {
    ...up,
    proxy,
    advance: (ms: number) => {
      t += ms;
    },
    get: () => proxy.handle(new Request('http://localhost/api/tricount?token=tSYNTH12345')),
  };
}

async function code(response: Response): Promise<string | undefined> {
  return ((await response.clone().json()) as { error?: { code?: string } }).error?.code;
}

describe('proxy session, cache and status mapping', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('concurrency and cache (D-21)', () => {
    it('answers two concurrent requests with exactly one login and one registry GET', async () => {
      const s = setup();
      const [a, b] = await Promise.all([s.get(), s.get()]);
      expect(a.status).toBe(200);
      expect(b.status).toBe(200);
      expect(s.counts).toEqual({ login: 1, registry: 1 });
      const [first, second] = await Promise.all([a.json(), b.json()]);
      expect(snapshotSchema.safeParse(first).success).toBe(true);
      expect(first.fetchedAt).toBe(second.fetchedAt);
    });

    it('shares one login between concurrent requests for different allowlisted tokens', async () => {
      const s = setup({}, { ...ENV, TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345,tSYNTH67890' });
      const [a, b] = await Promise.all([
        s.get(),
        s.proxy.handle(new Request('http://localhost/api/tricount?token=tSYNTH67890')),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect(s.counts).toEqual({ login: 1, registry: 2 });
    });

    it('serves a second call within 30 s from the cache with zero upstream calls', async () => {
      const s = setup();
      const first = await (await s.get()).json();
      s.advance(29_999);
      const second = await (await s.get()).json();
      expect(s.calls).toHaveLength(2);
      expect(second.fetchedAt).toBe(first.fetchedAt);
    });

    it('reads the registry again after 30 s but reuses the session (0 logins)', async () => {
      const s = setup();
      await s.get();
      s.advance(30_001);
      const response = await s.get();
      expect(response.status).toBe(200);
      expect(s.counts).toEqual({ login: 1, registry: 2 });
      expect((await response.json()).fetchedAt).toBe(toIsoInstant(T0 + 30_001));
    });

    it('logs in again once the session has less than a day left (6.5 days after login)', async () => {
      const s = setup();
      await s.get();
      s.advance(6.5 * DAY_MS);
      const response = await s.get();
      expect(response.status).toBe(200);
      expect(s.counts).toEqual({ login: 2, registry: 2 });
    });
  });

  describe('re-login once', () => {
    it('re-logs in once and retries once after a registry 403', async () => {
      const s = setup({ registry: sequence(status(403), registryOk) });
      const response = await s.get();
      expect(response.status).toBe(200);
      expect(s.counts).toEqual({ login: 2, registry: 2 });
    });

    it('treats a registry 401 like a 403', async () => {
      const s = setup({ registry: sequence(status(401), registryOk) });
      expect((await s.get()).status).toBe(200);
      expect(s.counts).toEqual({ login: 2, registry: 2 });
    });

    it('gives 502 UPSTREAM_AUTH after exactly two logins and two registry GETs, never looping', async () => {
      const s = setup({ registry: status(403) });
      const response = await s.get();
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_AUTH');
      expect(s.counts).toEqual({ login: 2, registry: 2 });
    });
  });

  describe('status mapping (DATA-06)', () => {
    it('maps a login 401 to 502 UPSTREAM_AUTH', async () => {
      const response = await setup({ login: status(401) }).get();
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_AUTH');
    });

    it('maps a login 422 to 502 UPSTREAM_CLIENT_OUTDATED', async () => {
      const response = await setup({ login: status(422) }).get();
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_CLIENT_OUTDATED');
    });

    it('maps a registry 422 to 502 UPSTREAM_CLIENT_OUTDATED', async () => {
      const response = await setup({ registry: status(422) }).get();
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_CLIENT_OUTDATED');
    });

    it('maps a registry 429 to 503 UPSTREAM_RATE_LIMITED after exactly one GET, and does not cache it', async () => {
      const s = setup({ registry: sequence(status(429), registryOk) });
      const first = await s.get();
      expect(first.status).toBe(503);
      expect(await code(first)).toBe('UPSTREAM_RATE_LIMITED');
      expect(s.counts).toEqual({ login: 1, registry: 1 });

      const second = await s.get();
      expect(second.status).toBe(200);
      expect(s.counts).toEqual({ login: 1, registry: 2 });
    });

    it('maps a login 429 to 503 UPSTREAM_RATE_LIMITED without a retry', async () => {
      const s = setup({ login: status(429) });
      const response = await s.get();
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_RATE_LIMITED');
      expect(s.counts).toEqual({ login: 1, registry: 0 });
    });

    it('maps a registry 500 to 503 UPSTREAM_UNAVAILABLE', async () => {
      const response = await setup({ registry: status(500) }).get();
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_UNAVAILABLE');
    });

    it('maps a timeout to 503 UPSTREAM_UNAVAILABLE', async () => {
      const timeout = new DOMException('The operation timed out', 'TimeoutError');
      const response = await setup({ registry: () => timeout }).get();
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_UNAVAILABLE');
    });

    it('maps a network error to 503 UPSTREAM_UNAVAILABLE', async () => {
      const response = await setup({ login: () => new TypeError('fetch failed') }).get();
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_UNAVAILABLE');
    });

    it('does not cache a failed login: the next call logs in again', async () => {
      const s = setup({ login: sequence(status(500), loginOk) });
      expect((await s.get()).status).toBe(503);
      expect((await s.get()).status).toBe(200);
      expect(s.counts.login).toBe(2);
    });
  });

  describe('upstream request shape', () => {
    it('gives every upstream call an abort signal', async () => {
      const s = setup();
      await s.get();
      expect(s.calls).toHaveLength(2);
      for (const call of s.calls) expect(call.init?.signal).toBeInstanceOf(AbortSignal);
    });

    it('sends TRICOUNT_USER_AGENT on every upstream request when it is set', async () => {
      const s = setup({}, { ...ENV, TRICOUNT_USER_AGENT: 'custom-ua/1' });
      await s.get();
      expect(s.calls).toHaveLength(2);
      for (const call of s.calls) {
        const headers = (call.init?.headers ?? {}) as Record<string, string>;
        expect(headers['User-Agent']).toBe('custom-ua/1');
      }
    });
  });

  describe('leak check', () => {
    it('keeps credentials, tokens and the upstream host out of responses and logs in every scenario', async () => {
      const scenarios: { login?: Handler; registry?: Handler }[] = [
        {},
        { registry: sequence(status(403), registryOk) },
        { registry: status(403) },
        { login: status(401) },
        { login: status(422) },
        { registry: status(422) },
        { registry: status(429) },
        { registry: status(500) },
        { registry: () => new DOMException('timed out', 'TimeoutError') },
        { login: () => new TypeError('fetch failed') },
        { registry: () => new Response(JSON.stringify({ Response: [] }), { status: 200 }) },
      ];
      const seen: number[] = [];
      for (const scenario of scenarios) {
        const response = await setup(scenario).get();
        seen.push(response.status);
        const haystack = `${await response.text()}\n${[...response.headers].join('\n')}`;
        for (const secret of LEAKABLE) expect(haystack).not.toContain(secret);
      }
      expect(seen).toContain(404);
      expect(seen).toContain(502);
      expect(seen).toContain(503);

      expect(errorSpy).toHaveBeenCalled();
      const logged = errorSpy.mock.calls.flat().map(String).join('\n');
      for (const secret of LEAKABLE) expect(logged).not.toContain(secret);
    });
  });
});
