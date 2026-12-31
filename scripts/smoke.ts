import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { nowMs } from '../shared/clock.ts';
import { snapshotSchema } from '../shared/snapshot.ts';

// Deployed lock-down matrix: read cases (400, 400, 403, 200 twice) plus write-gate cases (405, 415,
// 400, 400, 403, 404). No case ever sends a write that passes every gate: each write case is refused
// before Tricount is called, and the one that gets past the allowlist uses an entry id that cannot
// exist, so a PUT never reaches Tricount. The share token is the only secret involved: it is never
// logged, neither is any request body, nor any URL that contains the token.

type SmokeOptions = {
  baseUrl: string;
  token: string;
  expectCode?: string;
  fetch: typeof fetch;
  log: (line: string) => void;
};

type Case = {
  name: string;
  method: 'GET' | 'PUT' | 'POST';
  query: string;
  headers?: Record<string, string>;
  body?: string;
  expectStatus?: number;
  expectCode?: string;
};

export async function runSmoke(opts: SmokeOptions): Promise<boolean> {
  const endpoint = `${opts.baseUrl.replace(/\/$/, '')}/api/tricount`;
  const { token } = opts;
  const tokenCase = (name: string): Case => ({
    name,
    method: 'GET',
    query: `?token=${token}`,
    ...(opts.expectCode === undefined ? { expectStatus: 200 } : { expectCode: opts.expectCode }),
  });

  // A schema-shaped write aimed at an entry id that cannot exist. Variants below break one gate each.
  const NO_SUCH_ENTRY = 'smoke-no-such-entry';
  const writeBody = (overrides: Record<string, unknown> = {}) =>
    JSON.stringify({
      token,
      entryId: NO_SUCH_ENTRY,
      category: 'GROCERIES',
      categoryCustom: '',
      ...overrides,
    });
  const JSON_HEADERS = { 'Content-Type': 'application/json' };
  const postCase = (
    name: string,
    expectStatus: number,
    expectCode: string,
    init: Partial<Case>,
  ) => ({
    name,
    method: 'POST' as const,
    query: '',
    headers: JSON_HEADERS,
    expectStatus,
    expectCode,
    ...init,
  });

  const cases: Case[] = [
    {
      name: 'PUT',
      method: 'PUT',
      query: `?token=${token}`,
      expectStatus: 405,
      expectCode: 'METHOD_NOT_ALLOWED',
    },
    {
      name: 'malformed token',
      method: 'GET',
      query: '?token=bad',
      expectStatus: 400,
      expectCode: 'INVALID_TOKEN',
    },
    {
      name: 'extra parameter',
      method: 'GET',
      query: `?token=${token}&x=1`,
      expectStatus: 400,
      expectCode: 'INVALID_TOKEN',
    },
    {
      name: 'non-allowlisted token',
      method: 'GET',
      query: '?token=tZZZZZZZZZZZZ',
      expectStatus: 403,
      expectCode: 'TOKEN_NOT_ALLOWED',
    },
    tokenCase('allowlisted token (1st)'),
    tokenCase('allowlisted token (2nd)'),
    postCase('POST text/plain', 415, 'UNSUPPORTED_MEDIA_TYPE', {
      headers: { 'Content-Type': 'text/plain' },
      body: writeBody(),
    }),
    postCase('POST empty body', 400, 'INVALID_REQUEST', { body: '' }),
    postCase('POST extra field', 400, 'INVALID_REQUEST', { body: writeBody({ amount: 1 }) }),
    postCase('POST non-allowlisted token', 403, 'TOKEN_NOT_ALLOWED', {
      body: writeBody({ token: 'tZZZZZZZZZZZZ' }),
    }),
    // The only write case that calls Tricount (to resolve the entry), so with --expect it shares the
    // read cases' outcome (for example the outdated-client code) instead of a 404.
    opts.expectCode === undefined
      ? postCase('POST unknown entry', 404, 'ENTRY_NOT_FOUND', { body: writeBody() })
      : {
          name: 'POST unknown entry',
          method: 'POST',
          query: '',
          headers: JSON_HEADERS,
          body: writeBody(),
          expectCode: opts.expectCode,
        },
  ];

  let allPassed = true;
  for (const testCase of cases) {
    const started = nowMs();
    let passed = false;
    let detail = '';
    let statusText = '-';
    try {
      const response = await opts.fetch(`${endpoint}${testCase.query}`, {
        method: testCase.method,
        ...(testCase.headers === undefined ? {} : { headers: testCase.headers }),
        ...(testCase.body === undefined ? {} : { body: testCase.body }),
      });
      statusText = String(response.status);
      const text = await response.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        body = undefined;
      }
      const errorCode = (body as { error?: { code?: unknown } } | undefined)?.error?.code;
      const noStore = (response.headers.get('cache-control') ?? '').includes('no-store');
      const noCors = response.headers.get('access-control-allow-origin') === null;

      let contentOk: boolean;
      if (testCase.expectCode !== undefined) {
        contentOk =
          errorCode === testCase.expectCode &&
          (testCase.expectStatus === undefined || response.status === testCase.expectStatus);
        detail = typeof errorCode === 'string' ? errorCode : '-';
      } else {
        const parsed = snapshotSchema.safeParse(body);
        contentOk = response.status === testCase.expectStatus && parsed.success;
        detail = parsed.success
          ? `entries=${parsed.data.entries.length} bytes=${Buffer.byteLength(text)}`
          : typeof errorCode === 'string'
            ? errorCode
            : 'not-a-snapshot';
      }
      passed = contentOk && noStore && noCors;
      if (!noStore) detail += ' missing-no-store';
      if (!noCors) detail += ' cors-header-present';
    } catch (error) {
      // Only the error name: a message could echo the URL, which holds the token.
      detail = error instanceof Error ? error.name : 'Error';
    }
    allPassed &&= passed;
    opts.log(
      `${passed ? 'PASS' : 'FAIL'} ${testCase.name} ${statusText} ${detail} ${nowMs() - started}ms`,
    );
  }
  return allPassed;
}

function flag(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function main(argv: string[]): Promise<number> {
  const credsPath = resolve('.private/tricount-creds.dev.env');
  // Only TRICOUNT_ALLOWED_TOKENS is read; every other key in the file is ignored.
  const allowed = existsSync(credsPath)
    ? parseEnv(readFileSync(credsPath, 'utf8')).TRICOUNT_ALLOWED_TOKENS
    : undefined;
  const token = allowed
    ?.split(',')
    .map((entry) => entry.trim())
    .find((entry) => entry !== '');
  if (!token) {
    console.error(`No share token: add TRICOUNT_ALLOWED_TOKENS=<token> to ${credsPath}`);
    return 2;
  }
  const ok = await runSmoke({
    baseUrl: flag(argv, '--url') ?? 'https://expenses-bridge.vercel.app',
    token,
    expectCode: flag(argv, '--expect'),
    fetch: globalThis.fetch,
    log: (line) => console.log(line),
  });
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    () => {
      console.error('smoke failed');
      process.exit(1);
    },
  );
}
