import { describe, expect, it } from 'vitest';
import type { Credentials } from '../../server/config.ts';
import { putRegistryEntry, registryEntryUrl, UpstreamError } from '../../server/upstream.ts';

const CREDS: Credentials = {
  appId: 'APPID-FAKE-111',
  deviceToken: 'DEVICE-FAKE-222',
  userAgent: 'test-agent',
};
const SESSION = { token: 'SESSION-FAKE-333', userId: 42 };
const IDS = { registryId: 1, entryId: 101 };

type Call = { url: string; init: RequestInit | undefined };

function recordingFetch(answer: () => Response) {
  const calls: Call[] = [];
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    await Promise.resolve();
    return answer();
  }) as typeof fetch;
  return { calls, stub };
}

const ok = () => new Response('{"Response":[{"Id":{"id":101}}]}', { status: 200 });

describe('registryEntryUrl', () => {
  it('builds the entry URL from three integers', () => {
    expect(registryEntryUrl(42, 1, 101)).toBe(
      'https://api.tricount.bunq.com/v1/user/42/registry/1/registry-entry/101',
    );
  });

  it.each([
    ['a fraction', 1.5],
    ['NaN', Number.NaN],
    ['a numeric string cast', '101' as unknown as number],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('throws for %s in any position', (_label, bad) => {
    expect(() => registryEntryUrl(bad, 1, 101)).toThrow('non-integer id');
    expect(() => registryEntryUrl(42, bad, 101)).toThrow('non-integer id');
    expect(() => registryEntryUrl(42, 1, bad)).toThrow('non-integer id');
  });
});

describe('putRegistryEntry', () => {
  it('sends one PUT with the session header and exactly the two category fields', async () => {
    const up = recordingFetch(ok);
    await putRegistryEntry(SESSION, CREDS, up.stub, IDS, {
      category: 'GROCERIES',
      categoryCustom: '',
    });
    expect(up.calls).toHaveLength(1);
    const [call] = up.calls;
    expect(call?.url).toBe(
      'https://api.tricount.bunq.com/v1/user/42/registry/1/registry-entry/101',
    );
    expect(call?.init?.method).toBe('PUT');
    const headers = new Headers(call?.init?.headers);
    expect(headers.get('x-bunq-client-authentication')).toBe('SESSION-FAKE-333');
    expect(headers.get('user-agent')).toBe('test-agent');
    expect(JSON.parse(String(call?.init?.body))).toEqual({
      category: 'GROCERIES',
      category_custom: '',
    });
    expect(Object.keys(JSON.parse(String(call?.init?.body))).sort()).toEqual([
      'category',
      'category_custom',
    ]);
  });

  it('rebuilds the body from the two fields, so an extra property is never sent', async () => {
    const up = recordingFetch(ok);
    const write = { category: 'OTHER', categoryCustom: 'Regalos', amount: '-1.00' };
    await putRegistryEntry(SESSION, CREDS, up.stub, IDS, write);
    expect(JSON.parse(String(up.calls[0]?.init?.body))).toEqual({
      category: 'OTHER',
      category_custom: 'Regalos',
    });
  });

  it('resolves with nothing on success', async () => {
    const up = recordingFetch(ok);
    await expect(
      putRegistryEntry(SESSION, CREDS, up.stub, IDS, { category: 'OTHER', categoryCustom: 'x' }),
    ).resolves.toBeUndefined();
  });

  it.each([400, 403, 404, 429, 500])(
    'rejects with an UpstreamError carrying status %i',
    async (code) => {
      const up = recordingFetch(() => new Response('{}', { status: code }));
      const run = putRegistryEntry(SESSION, CREDS, up.stub, IDS, {
        category: 'GROCERIES',
        categoryCustom: '',
      });
      await expect(run).rejects.toBeInstanceOf(UpstreamError);
      await expect(run).rejects.toMatchObject({ status: code });
    },
  );

  it('makes no call when an id is not an integer', async () => {
    const up = recordingFetch(ok);
    const run = putRegistryEntry(
      SESSION,
      CREDS,
      up.stub,
      { registryId: 1, entryId: 1.5 },
      {
        category: 'GROCERIES',
        categoryCustom: '',
      },
    );
    await expect(run).rejects.toThrow('non-integer id');
    expect(up.calls).toHaveLength(0);
  });
});
