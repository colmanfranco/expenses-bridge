import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_AGENT } from '../../server/config.ts';
import { createProxy } from '../../server/handler.ts';
import { snapshotSchema } from '../../shared/snapshot.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

const BASE_ENV = {
  TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345',
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

const SECRETS = ['APPID-FAKE-111', 'DEVICE-FAKE-222', 'SESSION-FAKE-333', '@example.invalid'];

type Call = { url: string; init: RequestInit | undefined };

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

// Counting upstream stub: records every (url, init) pair it is asked for.
function upstream(registryEnvelope: unknown = { Response: [{ Registry: syntheticRegistry }] }) {
  const calls: Call[] = [];
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    if ((init?.method ?? 'GET') === 'POST') {
      return json({
        Response: [
          { Token: { token: 'SESSION-FAKE-333' } },
          { UserPerson: { id: 42, session_timeout: 604800 } },
        ],
      });
    }
    return json(registryEnvelope);
  }) as typeof fetch;
  return { calls, stub };
}

// Request headers as the plain object upstream.ts builds.
function sentHeaders(call: Call | undefined): Record<string, string> {
  return (call?.init?.headers ?? {}) as Record<string, string>;
}

function get(query: string, method = 'GET'): Request {
  return new Request(`http://localhost/api/tricount${query}`, { method });
}

function headerNames(response: Response): string[] {
  const names: string[] = [];
  response.headers.forEach((_value, key) => {
    names.push(key);
  });
  return names;
}

async function errorCode(response: Response): Promise<string | undefined> {
  return ((await response.json()) as { error?: { code?: string } }).error?.code;
}

describe('proxy gate', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('method and query shape', () => {
    it.each(['PUT', 'PATCH', 'DELETE'])(
      'answers a %s with 405 and Allow: GET, POST without an upstream call',
      async (method) => {
        const { calls, stub } = upstream();
        const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(
          get('?token=tSYNTH12345', method),
        );
        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
        expect(await errorCode(response)).toBe('METHOD_NOT_ALLOWED');
        expect(calls).toHaveLength(0);
      },
    );

    it('answers a POST carrying a query string with 400 INVALID_REQUEST and zero upstream calls', async () => {
      const { calls, stub } = upstream();
      const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(
        get('?token=tSYNTH12345', 'POST'),
      );
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe('INVALID_REQUEST');
      expect(calls).toHaveLength(0);
    });

    it.each([
      ['an extra parameter', '?token=tSYNTH12345&x=1'],
      ['a repeated token parameter', '?token=tSYNTH12345&token=tSYNTH12345'],
      ['no query at all', ''],
      ['a different parameter name', '?t=tSYNTH12345'],
      ['a too-short token', '?token=tBAD'],
      ['an upper-case first letter', '?token=TSYNTH12345'],
      ['an encoded slash', '?token=tSYNTH%2F12345'],
      ['dot segments', '?token=t..SYNTH1'],
      ['an empty token', '?token='],
    ])('answers %s with 400 INVALID_TOKEN and zero upstream calls', async (_label, query) => {
      const { calls, stub } = upstream();
      const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(get(query));
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe('INVALID_TOKEN');
      expect(calls).toHaveLength(0);
    });
  });

  describe('allowlist (fail closed)', () => {
    it('rejects a well-formed token that is not allowlisted with 403 and zero upstream calls', async () => {
      const { calls, stub } = upstream();
      const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(
        get('?token=tOTHER99999'),
      );
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe('TOKEN_NOT_ALLOWED');
      expect(calls).toHaveLength(0);
    });

    it.each([
      ['unset', undefined],
      ['empty', ''],
      ['blank', '   '],
      ['only commas', ' , ,'],
    ])(
      'rejects every token with 500 PROXY_NOT_CONFIGURED when the allowlist is %s',
      async (_label, value) => {
        const { calls, stub } = upstream();
        const env = { ...BASE_ENV, TRICOUNT_ALLOWED_TOKENS: value };
        const response = await createProxy({ env, fetch: stub }).handle(get('?token=tSYNTH12345'));
        expect(response.status).toBe(500);
        expect(await errorCode(response)).toBe('PROXY_NOT_CONFIGURED');
        expect(calls).toHaveLength(0);
      },
    );

    it('trims each allowlist entry', async () => {
      const { stub } = upstream();
      const env = { ...BASE_ENV, TRICOUNT_ALLOWED_TOKENS: ' tSYNTH12345 , tX1234567 ' };
      const response = await createProxy({ env, fetch: stub }).handle(get('?token=tSYNTH12345'));
      expect(response.status).toBe(200);
    });

    it('matches allowlist entries case-sensitively', async () => {
      const { calls, stub } = upstream();
      const env = { ...BASE_ENV, TRICOUNT_ALLOWED_TOKENS: 'tsynth12345' };
      const response = await createProxy({ env, fetch: stub }).handle(get('?token=tSYNTH12345'));
      expect(response.status).toBe(403);
      expect(calls).toHaveLength(0);
    });

    it('answers 500 PROXY_NOT_CONFIGURED with zero upstream calls when the device token is missing', async () => {
      const { calls, stub } = upstream();
      const env = { ...BASE_ENV, TRICOUNT_DEVICE_TOKEN: undefined };
      const response = await createProxy({ env, fetch: stub }).handle(get('?token=tSYNTH12345'));
      expect(response.status).toBe(500);
      expect(await errorCode(response)).toBe('PROXY_NOT_CONFIGURED');
      expect(calls).toHaveLength(0);
    });
  });

  describe('happy path', () => {
    it('answers 200 with a schema-valid snapshot and no-store caching', async () => {
      const { stub } = upstream();
      const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(
        get('?token=tSYNTH12345'),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      expect(snapshotSchema.safeParse(await response.json()).success).toBe(true);
    });

    it('sets no CORS header on any status', async () => {
      const { stub } = upstream();
      const proxy = createProxy({ env: BASE_ENV, fetch: stub });
      for (const request of [
        get('?token=tSYNTH12345'),
        get('?token=tOTHER99999'),
        get('?token=x'),
        get('?token=tSYNTH12345', 'POST'),
      ]) {
        const response = await proxy.handle(request);
        expect(headerNames(response).filter((name) => name.startsWith('access-control-'))).toEqual(
          [],
        );
      }
    });

    it('leaks no credential, session token or alias pointer in the body or headers', async () => {
      const { stub } = upstream();
      const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(
        get('?token=tSYNTH12345'),
      );
      const haystack = `${await response.text()}\n${[...response.headers].join('\n')}`;
      for (const secret of SECRETS) expect(haystack).not.toContain(secret);
    });

    it('leaks nothing in error responses either', async () => {
      const { stub } = upstream();
      const proxy = createProxy({ env: BASE_ENV, fetch: stub });
      for (const request of [get('?token=tOTHER99999'), get('?token=x'), get('', 'POST')]) {
        const response = await proxy.handle(request);
        const haystack = `${await response.text()}\n${[...response.headers].join('\n')}`;
        for (const secret of SECRETS) expect(haystack).not.toContain(secret);
      }
    });
  });

  describe('upstream requests', () => {
    it('logs in with a POST carrying the device token, then reads the registry with a GET', async () => {
      const { calls, stub } = upstream();
      await createProxy({ env: BASE_ENV, fetch: stub }).handle(get('?token=tSYNTH12345'));
      expect(calls).toHaveLength(2);

      const [login, registry] = calls;
      expect(login?.url).toBe('https://api.tricount.bunq.com/v1/session-registry-installation');
      expect(login?.init?.method).toBe('POST');
      expect(sentHeaders(login)['X-Bunq-Client-Authentication']).toBe('DEVICE-FAKE-222');

      expect(registry?.url).toBe(
        'https://api.tricount.bunq.com/v1/user/42/registry?public_identifier_token=tSYNTH12345',
      );
      expect(registry?.init?.method).toBe('GET');
      expect(sentHeaders(registry)['X-Bunq-Client-Authentication']).toBe('SESSION-FAKE-333');
    });

    it('sends the default User-Agent when TRICOUNT_USER_AGENT is unset', async () => {
      const { calls, stub } = upstream();
      await createProxy({ env: BASE_ENV, fetch: stub }).handle(get('?token=tSYNTH12345'));
      for (const call of calls) {
        expect(sentHeaders(call)['User-Agent']).toBe(DEFAULT_USER_AGENT);
      }
    });

    it('sends TRICOUNT_USER_AGENT when it is set', async () => {
      const { calls, stub } = upstream();
      const env = { ...BASE_ENV, TRICOUNT_USER_AGENT: 'custom-ua/1' };
      await createProxy({ env, fetch: stub }).handle(get('?token=tSYNTH12345'));
      expect(calls).toHaveLength(2);
      for (const call of calls) {
        expect(sentHeaders(call)['User-Agent']).toBe('custom-ua/1');
      }
    });

    it('answers 404 TRICOUNT_NOT_FOUND when the registry envelope is empty', async () => {
      const { stub } = upstream({ Response: [] });
      const response = await createProxy({ env: BASE_ENV, fetch: stub }).handle(
        get('?token=tSYNTH12345'),
      );
      expect(response.status).toBe(404);
      expect(await errorCode(response)).toBe('TRICOUNT_NOT_FOUND');
    });
  });
});
