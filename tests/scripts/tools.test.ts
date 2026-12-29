import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scanPaths } from '../../scripts/check-bundle.ts';
import { runSmoke } from '../../scripts/smoke.ts';
import { createProxy } from '../../server/handler.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

const TOKEN = 'tSYNTH12345';
const ENV = {
  TRICOUNT_ALLOWED_TOKENS: TOKEN,
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

function upstreamStub(registryStatus = 200): typeof fetch {
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'POST') {
      return new Response(
        JSON.stringify({
          Response: [
            { Token: { token: 'SESSION-FAKE-333' } },
            { UserPerson: { id: 42, session_timeout: 604800 } },
          ],
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ Response: [{ Registry: syntheticRegistry }] }), {
      status: registryStatus,
    });
  }) as typeof fetch;
}

// A stub fetch routed straight into a real proxy, as the deployed function would answer.
function routedInto(env: Record<string, string>, registryStatus = 200): typeof fetch {
  const proxy = createProxy({ env, fetch: upstreamStub(registryStatus) });
  return (async (input: RequestInfo | URL, init?: RequestInit) =>
    proxy.handle(new Request(String(input), init))) as typeof fetch;
}

describe('runSmoke', () => {
  let lines: string[];
  const log = (line: string) => {
    lines.push(line);
  };
  beforeEach(() => {
    lines = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('passes the whole lock-down matrix and logs one PASS line per case', async () => {
    const ok = await runSmoke({
      baseUrl: 'https://example.test',
      token: TOKEN,
      fetch: routedInto(ENV),
      log,
    });
    expect(ok).toBe(true);
    expect(lines).toHaveLength(6);
    for (const line of lines) expect(line.startsWith('PASS ')).toBe(true);
    expect(lines.join('\n')).toContain('allowlisted token (1st)');
    expect(lines.join('\n')).toContain('allowlisted token (2nd)');
  });

  it('fails, with a FAIL line, when a non-allowlisted token is answered 200', async () => {
    // Allowlist that includes the probe token: the lock-down is broken.
    const broken = routedInto({ ...ENV, TRICOUNT_ALLOWED_TOKENS: `${TOKEN},tZZZZZZZZZZZZ` });
    const ok = await runSmoke({
      baseUrl: 'https://example.test',
      token: TOKEN,
      fetch: broken,
      log,
    });
    expect(ok).toBe(false);
    const failing = lines.filter((line) => line.startsWith('FAIL '));
    expect(failing).toHaveLength(1);
    expect(failing[0]).toContain('non-allowlisted token');
  });

  it('passes with expectCode when the upstream answers 422', async () => {
    const ok = await runSmoke({
      baseUrl: 'https://example.test',
      token: TOKEN,
      expectCode: 'UPSTREAM_CLIENT_OUTDATED',
      fetch: routedInto(ENV, 422),
      log,
    });
    expect(lines.filter((line) => line.startsWith('FAIL '))).toEqual([]);
    expect(ok).toBe(true);
  });

  it('never logs the token, even when fetch throws', async () => {
    await runSmoke({
      baseUrl: 'https://example.test',
      token: TOKEN,
      fetch: routedInto(ENV),
      log,
    });
    const throwing = (async () => {
      throw new TypeError(`connect failed for ?token=${TOKEN}`);
    }) as typeof fetch;
    const ok = await runSmoke({
      baseUrl: 'https://example.test',
      token: TOKEN,
      fetch: throwing,
      log,
    });
    expect(ok).toBe(false);
    expect(lines.join('\n')).not.toContain(TOKEN);
    expect(lines.join('\n')).toContain('TypeError');
  });

  it('fails a case whose response lacks no-store or carries a CORS header', async () => {
    const proxyFetch = routedInto(ENV);
    const leaky = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await proxyFetch(input, init);
      const headers = new Headers(response.headers);
      headers.set('access-control-allow-origin', '*');
      return new Response(await response.text(), { status: response.status, headers });
    }) as typeof fetch;
    const ok = await runSmoke({ baseUrl: 'https://example.test', token: TOKEN, fetch: leaky, log });
    expect(ok).toBe(false);
    expect(lines.every((line) => line.startsWith('FAIL '))).toBe(true);
  });
});

describe('scanPaths', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'eb-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('reports the file and label, never the value', () => {
    mkdirSync(join(dir, 'assets'));
    const file = join(dir, 'assets', 'index.js');
    writeFileSync(file, 'const a = "DEVICE-FAKE-222";');
    writeFileSync(join(dir, 'clean.js'), 'const b = 1;');
    const hits = scanPaths([dir], [{ label: 'TRICOUNT_DEVICE_TOKEN', value: 'DEVICE-FAKE-222' }]);
    expect(hits).toEqual([{ file, label: 'TRICOUNT_DEVICE_TOKEN' }]);
    expect(JSON.stringify(hits)).not.toContain('DEVICE-FAKE-222');
  });

  it('returns nothing for a clean directory', () => {
    writeFileSync(join(dir, 'index.js'), 'console.log("hello");');
    expect(scanPaths([dir], [{ label: 'X', value: 'DEVICE-FAKE-222' }])).toEqual([]);
  });

  it('scans a single file path and ignores empty needles', () => {
    const file = join(dir, 'creds.env');
    writeFileSync(file, 'TRICOUNT_ALLOWED_TOKENS=tSYNTH12345\n');
    expect(scanPaths([file], [{ label: 'EMPTY', value: '' }])).toEqual([]);
    expect(scanPaths([file], [{ label: 'TRICOUNT_ALLOWED_TOKENS', value: 'tSYNTH12345' }])).toEqual(
      [{ file, label: 'TRICOUNT_ALLOWED_TOKENS' }],
    );
  });
});
