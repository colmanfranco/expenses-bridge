import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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

describe('check-bundle CLI fails closed', () => {
  const script = resolve(process.cwd(), 'scripts/check-bundle.ts');
  const FAKE_DEVICE = 'DEVICE-FAKE-CLI-777';
  const FAKE_APP = 'APPID-FAKE-CLI-888';
  let root: string;

  const run = (args: string[]) => {
    const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
    return {
      status: result.status,
      out: result.stdout,
      err: result.stderr,
      all: `${result.stdout}${result.stderr}`,
    };
  };
  const writeCreds = (name: string, body: string) => {
    mkdirSync(join(root, '.private'), { recursive: true });
    writeFileSync(join(root, '.private', name), body);
  };
  const writeFakeCreds = () =>
    writeCreds(
      'tricount-creds.env',
      `TRICOUNT_APP_ID=${FAKE_APP}\nTRICOUNT_DEVICE_TOKEN=${FAKE_DEVICE}\nTRICOUNT_ALLOWED_TOKENS=tFAKECLI123\n`,
    );
  const writeDist = (body: string) => {
    mkdirSync(join(root, 'dist'), { recursive: true });
    writeFileSync(join(root, 'dist', 'index.js'), body);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'eb-cli-'));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('refuses a default run when no credential file exists, naming the missing files', () => {
    writeDist('const a = 1;');
    const result = run([]);
    expect(result.status).not.toBe(0);
    expect(result.out).not.toContain('clean (');
    expect(result.err).toContain('.private/tricount-creds.env');
    expect(result.err).toContain('.private/tricount-creds.dev.env');
  });

  it('refuses when a credential file exists but every variable is empty, naming the variables', () => {
    writeDist('const a = 1;');
    writeCreds('tricount-creds.env', 'TRICOUNT_APP_ID=\nTRICOUNT_DEVICE_TOKEN=\n');
    const result = run([]);
    expect(result.status).not.toBe(0);
    expect(result.out).not.toContain('clean (');
    expect(result.err).toContain('TRICOUNT_APP_ID');
    expect(result.err).toContain('TRICOUNT_DEVICE_TOKEN');
  });

  it('refuses --secrets-only with no paths', () => {
    writeFakeCreds();
    const result = run(['--secrets-only']);
    expect(result.status).not.toBe(0);
    expect(result.out).not.toContain('clean (');
    expect(result.err.toLowerCase()).toContain('usage');
  });

  it('scans a path given before --secrets-only', () => {
    writeFakeCreds();
    writeFileSync(join(root, 'README.md'), `leaked ${FAKE_DEVICE}`);
    const result = run(['README.md', '--secrets-only']);
    expect(result.status).toBe(1);
    expect(result.all).toContain('README.md: TRICOUNT_DEVICE_TOKEN');
    expect(result.all).not.toContain(FAKE_DEVICE);
  });

  it('reports a seeded credential in dist/ by label only', () => {
    writeFakeCreds();
    writeDist(`const a = "${FAKE_APP}";`);
    const result = run([]);
    expect(result.status).toBe(1);
    expect(result.all).toContain('TRICOUNT_APP_ID');
    expect(result.all).not.toContain(FAKE_APP);
  });

  it('prints clean when credentials are loaded and nothing leaks', () => {
    writeFakeCreds();
    writeDist('const a = 1;');
    const result = run([]);
    expect(result.status).toBe(0);
    expect(result.out).toMatch(/^clean \(1 files, 3 needles?/);
  });

  it('errors, naming it, on a path that does not exist', () => {
    writeFakeCreds();
    const result = run(['--secrets-only', 'no-such-file.md']);
    expect(result.status).not.toBe(0);
    expect(result.out).not.toContain('clean (');
    expect(result.err).toContain('no-such-file.md');
  });

  it('errors when zero files were scanned', () => {
    writeFakeCreds();
    mkdirSync(join(root, 'empty'));
    const secrets = run(['--secrets-only', 'empty']);
    expect(secrets.status).not.toBe(0);
    expect(secrets.out).not.toContain('clean (');
    mkdirSync(join(root, 'dist'));
    const dist = run([]);
    expect(dist.status).not.toBe(0);
    expect(dist.out).not.toContain('clean (');
  });

  it('--markers-only passes without credentials and says secrets were NOT checked', () => {
    writeDist('const a = 1;');
    const result = run(['--markers-only']);
    expect(result.status).toBe(0);
    expect(result.out.startsWith('clean (')).toBe(false);
    expect(result.out).toContain('markers only');
    expect(result.out).toContain('NOT checked');
  });

  it('--markers-only still fails on an upstream marker', () => {
    writeDist('fetch("https://api.tricount.bunq.com/v1")');
    const result = run(['--markers-only']);
    expect(result.status).toBe(1);
    expect(result.all).toContain('api.tricount.bunq.com');
  });

  it('rejects --markers-only combined with --secrets-only', () => {
    writeFakeCreds();
    writeFileSync(join(root, 'README.md'), 'hello');
    const result = run(['--markers-only', '--secrets-only', 'README.md']);
    expect(result.status).not.toBe(0);
    expect(result.out).not.toContain('clean (');
    expect(result.err.toLowerCase()).toContain('usage');
  });
});
