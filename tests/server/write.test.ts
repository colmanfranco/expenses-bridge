import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProxy } from '../../server/handler.ts';
import { WRITE_LOCKOUT_MS } from '../../shared/categoryWrite.ts';
import { isoToMs } from '../../shared/clock.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

const ENV = {
  TRICOUNT_ALLOWED_TOKENS: 'tSYNTH12345',
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

// Credentials, tokens, the upstream host and the numeric ids that must never reach a response.
const LEAKABLE = [
  'APPID-FAKE-111',
  'DEVICE-FAKE-222',
  'SESSION-FAKE-333',
  'tSYNTH12345',
  'api.tricount.bunq.com',
  '112',
  '/registry/1/',
];

const T0 = isoToMs('2026-12-31T10:00:00.000Z');

type Call = { url: string; init: RequestInit | undefined };
// A handler answers the nth (0-based) call of its kind: a Response, or an Error that is thrown.
type Handler = (n: number) => Response | Error;

const loginBody = {
  Response: [
    { Token: { token: 'SESSION-FAKE-333' } },
    { UserPerson: { id: 42, session_timeout: 604800 } },
  ],
};

const loginOk: Handler = () => new Response(JSON.stringify(loginBody), { status: 200 });
const registryOk: Handler = () =>
  new Response(JSON.stringify({ Response: [{ Registry: syntheticRegistry }] }), { status: 200 });
const putOk: Handler = () =>
  new Response(JSON.stringify({ Response: [{ Id: { id: 1 } }] }), { status: 200 });
const status =
  (code: number): Handler =>
  () =>
    new Response(JSON.stringify({ Error: [{ error_description: 'nope' }] }), { status: code });
const sequence =
  (...handlers: Handler[]): Handler =>
  (n) =>
    (handlers[n] ?? handlers[handlers.length - 1] ?? putOk)(n);

type Handlers = { login?: Handler; registry?: Handler; put?: Handler };

// Routes the stub by URL and method: POST to session-registry-installation is a login, a GET of
// /registry? is a read, a PUT of /registry-entry/ is a write.
function upstream(handlers: Handlers = {}) {
  const calls: Call[] = [];
  const counts = { login: 0, registry: 0, put: 0 };
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    await Promise.resolve();
    let kind: 'login' | 'registry' | 'put' | undefined;
    if (init?.method === 'POST' && url.includes('session-registry-installation')) kind = 'login';
    else if (init?.method === 'PUT' && url.includes('/registry-entry/')) kind = 'put';
    else if (init?.method === 'GET' && url.includes('/registry?')) kind = 'registry';
    if (kind === undefined) return new Response('{}', { status: 500 });
    const handler = handlers[kind] ?? { login: loginOk, registry: registryOk, put: putOk }[kind];
    const answer = handler(counts[kind]++);
    if (answer instanceof Error) throw answer;
    return answer;
  }) as typeof fetch;
  return {
    calls,
    counts,
    stub,
    puts: () => calls.filter((call) => call.init?.method === 'PUT'),
    reads: () => calls.filter((call) => call.init?.method === 'GET'),
  };
}

function setup(handlers: Handlers = {}, env: Record<string, string> = ENV) {
  const up = upstream(handlers);
  let t = T0;
  const proxy = createProxy({ env, fetch: up.stub, now: () => t });
  const request = (body: string, headers: Record<string, string> = JSON_HEADERS) =>
    proxy.handle(new Request('http://localhost/api/tricount', { method: 'POST', headers, body }));
  return {
    ...up,
    advance: (ms: number) => {
      t += ms;
    },
    get: () => proxy.handle(new Request('http://localhost/api/tricount?token=tSYNTH12345')),
    post: (body: unknown, headers: Record<string, string> = JSON_HEADERS) =>
      request(JSON.stringify(body), headers),
    postRaw: request,
  };
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function code(response: Response): Promise<string | undefined> {
  return ((await response.clone().json()) as { error?: { code?: string } }).error?.code;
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

describe('category write hardening', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('content type and origin gates', () => {
    it('answers text/plain with 415 UNSUPPORTED_MEDIA_TYPE and zero upstream calls', async () => {
      const s = setup();
      const response = await s.post(write('e-12', 'GROCERIES'), { 'Content-Type': 'text/plain' });
      expect(response.status).toBe(415);
      expect(await code(response)).toBe('UNSUPPORTED_MEDIA_TYPE');
      expect(s.calls).toHaveLength(0);
    });

    it('answers a missing content type with 415', async () => {
      const s = setup();
      const response = await s.postRaw(JSON.stringify(write('e-12', 'GROCERIES')), {});
      expect(response.status).toBe(415);
      expect(s.calls).toHaveLength(0);
    });

    it('accepts application/json with a charset parameter', async () => {
      const s = setup();
      const response = await s.post(write('e-12', 'GROCERIES'), {
        'Content-Type': 'Application/JSON; charset=utf-8',
      });
      expect(response.status).toBe(200);
    });

    it.each(['cross-site', 'same-site'])(
      'answers Sec-Fetch-Site %s with 403 CROSS_SITE_REQUEST and zero upstream calls',
      async (site) => {
        const s = setup();
        const response = await s.post(write('e-12', 'GROCERIES'), {
          ...JSON_HEADERS,
          'Sec-Fetch-Site': site,
        });
        expect(response.status).toBe(403);
        expect(await code(response)).toBe('CROSS_SITE_REQUEST');
        expect(s.calls).toHaveLength(0);
      },
    );

    it.each(['same-origin', 'none'])('accepts Sec-Fetch-Site %s', async (site) => {
      const s = setup();
      const response = await s.post(write('e-12', 'GROCERIES'), {
        ...JSON_HEADERS,
        'Sec-Fetch-Site': site,
      });
      expect(response.status).toBe(200);
    });
  });

  describe('body size and strict schema', () => {
    it('answers a 3000-byte body with 413 INVALID_REQUEST and zero upstream calls', async () => {
      const s = setup();
      const response = await s.postRaw(JSON.stringify({ pad: 'x'.repeat(3000) }));
      expect(response.status).toBe(413);
      expect(await code(response)).toBe('INVALID_REQUEST');
      expect(s.calls).toHaveLength(0);
    });

    const invalid: [string, unknown][] = [
      ['an extra field', { ...write('e-12', 'GROCERIES'), amount: '1.00' }],
      ['category SHOPPING', write('e-12', 'SHOPPING')],
      ['category INSURANCE', write('e-12', 'INSURANCE')],
      ['OTHER with blank text', write('e-12', 'OTHER', '   ')],
      ['a built-in category with text', write('e-12', 'GROCERIES', 'Regalos')],
      ['a control character', write('e-12', 'OTHER', 'a\u0007b')],
      ['41 code points', write('e-12', 'OTHER', 'x'.repeat(41))],
      ['an entry id with a slash', write('e-12/../1', 'GROCERIES')],
      ['a malformed token', { ...write('e-12', 'GROCERIES'), token: 'x' }],
      ['an array body', [write('e-12', 'GROCERIES')]],
    ];
    it.each(invalid)(
      'answers %s with 400 INVALID_REQUEST and zero upstream calls',
      async (_l, body) => {
        const s = setup();
        const response = await s.post(body);
        expect(response.status).toBe(400);
        expect(await code(response)).toBe('INVALID_REQUEST');
        expect(s.calls).toHaveLength(0);
      },
    );

    it('answers invalid JSON with 400 INVALID_REQUEST and zero upstream calls', async () => {
      const s = setup();
      const response = await s.postRaw('{not json');
      expect(response.status).toBe(400);
      expect(await code(response)).toBe('INVALID_REQUEST');
      expect(s.calls).toHaveLength(0);
    });

    it('accepts 40 code points including an emoji', async () => {
      const s = setup();
      const text = `${'ñ'.repeat(39)}😀`;
      expect([...text]).toHaveLength(40);
      const response = await s.post(write('e-12', 'OTHER', text));
      expect(response.status).toBe(200);
      expect(JSON.parse(String(s.puts()[0]?.init?.body)).category_custom).toBe(text);
    });

    // WR-01: the length bound is checked on the trimmed text, so the trimmed text is what is sent.
    it('forwards the trimmed custom text, not the padding the bound ignored', async () => {
      const s = setup();
      const padded = `  Regalos${' '.repeat(500)}`;
      const response = await s.post(write('e-12', 'OTHER', padded));
      expect(response.status).toBe(200);
      expect(JSON.parse(String(s.puts()[0]?.init?.body)).category_custom).toBe('Regalos');
      const snapshot = await (await s.get()).json();
      const entry = snapshot.entries.find((e: { id: string }) => e.id === 'e-12');
      expect(entry.categoryCustom).toBe('Regalos');
    });

    // D-22: SHOPPING, INSURANCE and OTHER with no text are the built-in categories of Tricount.
    it.each(['SHOPPING', 'INSURANCE', 'OTHER'])(
      'writes %s with empty text as exactly one category-only PUT',
      async (category) => {
        const s = setup();
        const response = await s.post(write('e-12', category));
        expect(response.status).toBe(200);
        expect(s.puts()).toHaveLength(1);
        expect(JSON.parse(String(s.puts()[0]?.init?.body))).toEqual({
          category,
          category_custom: '',
        });
      },
    );

    it.each([
      ['SHOPPING with custom text', write('e-12', 'SHOPPING', 'x')],
      ['an unknown category', write('e-12', 'WEIRD')],
    ])('answers %s with 400 INVALID_REQUEST and zero upstream calls (D-22)', async (_l, body) => {
      const s = setup();
      const response = await s.post(body);
      expect(response.status).toBe(400);
      expect(await code(response)).toBe('INVALID_REQUEST');
      expect(s.calls).toHaveLength(0);
    });

    it('still refuses OTHER with a whitespace-only label', async () => {
      const s = setup();
      const response = await s.post(write('e-12', 'OTHER', '   '));
      expect(response.status).toBe(400);
      expect(s.calls).toHaveLength(0);
    });

    it('treats whitespace-only custom text with a predefined category as empty', async () => {
      const s = setup();
      const response = await s.post(write('e-12', 'GROCERIES', '   '));
      expect(response.status).toBe(200);
      expect(JSON.parse(String(s.puts()[0]?.init?.body)).category_custom).toBe('');
    });
  });

  describe('allowlist', () => {
    it('answers a token that is not allowlisted with 403 and zero upstream calls', async () => {
      const s = setup();
      const response = await s.post({ ...write('e-12', 'GROCERIES'), token: 'tOTHER99999' });
      expect(response.status).toBe(403);
      expect(await code(response)).toBe('TOKEN_NOT_ALLOWED');
      expect(s.calls).toHaveLength(0);
    });

    it('answers an empty allowlist with 500 PROXY_NOT_CONFIGURED and zero upstream calls', async () => {
      const s = setup({}, { ...ENV, TRICOUNT_ALLOWED_TOKENS: '' });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(500);
      expect(await code(response)).toBe('PROXY_NOT_CONFIGURED');
      expect(s.calls).toHaveLength(0);
    });
  });

  describe('entry resolution', () => {
    it('reloads the registry once for an unknown uuid and answers 404 ENTRY_NOT_FOUND', async () => {
      const s = setup();
      const response = await s.post(write('e-nope', 'GROCERIES'));
      expect(response.status).toBe(404);
      expect(await code(response)).toBe('ENTRY_NOT_FOUND');
      expect(s.reads()).toHaveLength(1);
      expect(s.puts()).toHaveLength(0);
    });

    it('answers a second unknown uuid within 30 s with 404 and no new registry read', async () => {
      const s = setup();
      await s.post(write('e-nope', 'GROCERIES'));
      s.advance(29_000);
      const response = await s.post(write('e-nope-2', 'GROCERIES'));
      expect(response.status).toBe(404);
      expect(s.reads()).toHaveLength(1);
    });

    it('shares one registry read between concurrent writes that all need the index', async () => {
      const s = setup();
      const responses = await Promise.all([
        s.post(write('e-12', 'GROCERIES')),
        s.post(write('e-nope', 'GROCERIES')),
        s.post(write('e-nope-2', 'GROCERIES')),
      ]);
      expect(responses.map((response) => response.status)).toEqual([200, 404, 404]);
      expect(s.reads()).toHaveLength(1);
    });

    it('spaces out unknown-uuid reloads after a failed reload, not only after a successful one', async () => {
      const s = setup({ registry: sequence(registryOk, status(500), registryOk) });
      await s.post(write('e-12', 'GROCERIES'));
      s.advance(30_001);
      expect((await s.post(write('e-nope', 'GROCERIES'))).status).toBeGreaterThanOrEqual(500);
      s.advance(1_000);
      const response = await s.post(write('e-nope-2', 'GROCERIES'));
      expect(response.status).toBe(404);
      expect(s.reads()).toHaveLength(2);
    });

    it('reloads the registry for an unknown uuid once the index is older than 30 s', async () => {
      const s = setup();
      await s.post(write('e-12', 'GROCERIES'));
      s.advance(30_001);
      const response = await s.post(write('e-nope', 'GROCERIES'));
      expect(response.status).toBe(404);
      expect(s.reads()).toHaveLength(2);
    });

    it.each([
      ['e-04', 'an income'],
      ['e-05', 'a settle-up'],
      ['e-06', 'an INACTIVE entry'],
    ])('answers %s (%s) with 409 ENTRY_NOT_WRITABLE and no PUT', async (entryId) => {
      const s = setup();
      const response = await s.post(write(entryId, 'GROCERIES'));
      expect(response.status).toBe(409);
      expect(await code(response)).toBe('ENTRY_NOT_WRITABLE');
      expect(s.puts()).toHaveLength(0);
    });

    // 02.1-SPIKE.md reads `SETTLED write: unmeasured`: a SETTLED entry is sent upstream (RESEARCH A8).
    it('writes a SETTLED entry while 02.1-SPIKE.md reads SETTLED write: unmeasured', async () => {
      const s = setup();
      const response = await s.post(write('e-07', 'GROCERIES'));
      expect(response.status).toBe(200);
      expect(s.puts()).toHaveLength(1);
    });
  });

  describe('re-login once', () => {
    it('re-logs in once and retries the PUT once after a 403', async () => {
      const s = setup({ put: sequence(status(403), putOk) });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(200);
      expect(s.counts).toEqual({ login: 2, registry: 1, put: 2 });
    });

    // WR-07: a refused write is not a credentials problem the operator fixes by registering anew.
    it('answers 502 WRITE_REFUSED after exactly two PUTs when both are refused', async () => {
      const s = setup({ put: status(403) });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('WRITE_REFUSED');
      expect(s.counts.put).toBe(2);
    });

    it('answers 502 WRITE_REFUSED for a PUT 404 without retrying it', async () => {
      const s = setup({ put: status(404) });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('WRITE_REFUSED');
      expect(s.counts.put).toBe(1);
    });

    it('keeps 502 UPSTREAM_AUTH when the login itself is refused', async () => {
      const s = setup({ login: status(401) });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_AUTH');
      expect(s.counts.put).toBe(0);
    });

    it('keeps 502 UPSTREAM_AUTH when the re-login after a refused PUT is refused', async () => {
      const s = setup({ put: status(403), login: sequence(loginOk, status(401)) });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_AUTH');
      expect(s.counts.put).toBe(1);
    });
  });

  describe('rate-limit lockout (D-17)', () => {
    it('answers a PUT 429 with 503 UPSTREAM_RATE_LIMITED and never retries it', async () => {
      const s = setup({ put: status(429) });
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_RATE_LIMITED');
      expect(s.counts.put).toBe(1);
    });

    it('fails the next writes fast with Retry-After until WRITE_LOCKOUT_MS has passed', async () => {
      const s = setup({ put: sequence(status(429), putOk) });
      await s.post(write('e-12', 'GROCERIES'));
      const before = s.calls.length;

      s.advance(100_000);
      const locked = await s.post(write('e-11', 'GROCERIES'));
      expect(locked.status).toBe(503);
      expect(await code(locked)).toBe('UPSTREAM_RATE_LIMITED');
      expect(locked.headers.get('retry-after')).toBe(String((WRITE_LOCKOUT_MS - 100_000) / 1000));
      expect(s.calls).toHaveLength(before);

      s.advance(WRITE_LOCKOUT_MS - 100_000);
      const open = await s.post(write('e-11', 'GROCERIES'));
      expect(open.status).toBe(200);
      expect(s.counts.put).toBe(2);
    });

    it('starts the lockout on a 429 from a read too, leaving the GET answer unchanged', async () => {
      const s = setup({ registry: sequence(status(429), registryOk) });
      const read = await s.get();
      expect(read.status).toBe(503);
      expect(await code(read)).toBe('UPSTREAM_RATE_LIMITED');
      const before = s.calls.length;
      const response = await s.post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(503);
      expect(response.headers.get('retry-after')).toBe(String(WRITE_LOCKOUT_MS / 1000));
      expect(s.calls).toHaveLength(before);
    });
  });

  describe('error mapping', () => {
    it('maps a PUT 422 to 502 UPSTREAM_CLIENT_OUTDATED', async () => {
      const response = await setup({ put: status(422) }).post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(502);
      expect(await code(response)).toBe('UPSTREAM_CLIENT_OUTDATED');
    });

    it('maps a PUT 400 to 503 UPSTREAM_UNAVAILABLE', async () => {
      const response = await setup({ put: status(400) }).post(write('e-12', 'GROCERIES'));
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_UNAVAILABLE');
    });

    it('maps a network error to 503 UPSTREAM_UNAVAILABLE', async () => {
      const response = await setup({ put: () => new TypeError('fetch failed') }).post(
        write('e-12', 'GROCERIES'),
      );
      expect(response.status).toBe(503);
      expect(await code(response)).toBe('UPSTREAM_UNAVAILABLE');
    });

    it('does not patch the cached snapshot when the PUT fails', async () => {
      const s = setup({ put: status(500) });
      const before = await (await s.get()).json();
      await s.post(write('e-12', 'GROCERIES'));
      const after = await (await s.get()).json();
      expect(after).toEqual(before);
    });
  });

  describe('leaks and CORS', () => {
    it('keeps numeric ids, credentials and the upstream host out of write responses and logs', async () => {
      const scenarios: [Handlers, unknown, Record<string, string>?][] = [
        [{}, write('e-12', 'GROCERIES')],
        [{}, write('e-04', 'GROCERIES')],
        [{}, write('e-nope', 'GROCERIES')],
        [{ put: status(403) }, write('e-12', 'GROCERIES')],
        [{ put: status(429) }, write('e-12', 'GROCERIES')],
        [{ put: status(422) }, write('e-12', 'GROCERIES')],
        [{ put: () => new TypeError('fetch failed') }, write('e-12', 'GROCERIES')],
        [{}, write('e-12', 'SHOPPING')],
        [{}, write('e-12', 'GROCERIES'), { 'Content-Type': 'text/plain' }],
      ];
      for (const [handlers, body, headers] of scenarios) {
        errorSpy.mockClear();
        const response = await setup(handlers).post(body, headers);
        const logged = errorSpy.mock.calls.map((args: unknown[]) => args.join(' ')).join('\n');
        const haystack = `${await response.text()}\n${[...response.headers].join('\n')}\n${logged}`;
        for (const secret of LEAKABLE) expect(haystack).not.toContain(secret);
        const names: string[] = [];
        response.headers.forEach((_value, key) => {
          names.push(key);
        });
        expect(names.filter((name) => name.startsWith('access-control-'))).toEqual([]);
      }
    });

    it('sends the PUT with constants-only URL and a body of exactly the two category fields', async () => {
      const s = setup();
      await s.post(write('e-12', 'OTHER', 'Regalos'));
      const put = s.puts()[0];
      expect(put?.url).toBe(
        'https://api.tricount.bunq.com/v1/user/42/registry/1/registry-entry/112',
      );
      expect(JSON.parse(String(put?.init?.body))).toEqual({
        category: 'OTHER',
        category_custom: 'Regalos',
      });
    });
  });
});
