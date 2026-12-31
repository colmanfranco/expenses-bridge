import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { joinTricount } from '../../scripts/join-tricount.ts';

type Call = { url: string; method: string; init: RequestInit | undefined };

const FAKE_TOKEN = 'tFAKEJOIN123';
const FAKE_DEVICE = 'DEVICE-JOIN-FAKE';
const FAKE_APP = 'APP-JOIN-FAKE';
const FAKE_SESSION = 'SESSION-JOIN-FAKE';
const FAKE_USER = '987654321';

const LOGIN_OK = {
  Response: [
    { Token: { token: FAKE_SESSION } },
    { UserPerson: { id: Number(FAKE_USER), session_timeout: 604800 } },
    { TokenDevice: { token: FAKE_DEVICE } },
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function stubWith(joinStatus = 200) {
  const calls: Call[] = [];
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method, init });
    if (method === 'POST' && url.endsWith('/v1/session-registry-installation')) {
      return json(LOGIN_OK);
    }
    if (method === 'POST' && url.endsWith(`/v1/user/${FAKE_USER}/registry-synchronization`)) {
      return json({ Response: [] }, joinStatus);
    }
    return json({}, 404);
  }) as typeof fetch;
  return { calls, stub };
}

let dir: string;
let credsPath: string;
let tokensPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eb-join-'));
  credsPath = join(dir, 'creds.env');
  tokensPath = join(dir, 'tokens.env');
  writeFileSync(credsPath, `TRICOUNT_APP_ID=${FAKE_APP}\nTRICOUNT_DEVICE_TOKEN=${FAKE_DEVICE}\n`);
  writeFileSync(tokensPath, `TRICOUNT_ALLOWED_TOKENS=${FAKE_TOKEN}\n`);
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const SECRETS = [FAKE_TOKEN, FAKE_DEVICE, FAKE_APP, FAKE_SESSION, FAKE_USER];

function expectNoSecret(text: string): void {
  for (const secret of SECRETS) expect(text).not.toContain(secret);
}

describe('joinTricount', () => {
  it('logs in, then sends exactly one join with the verified body and the session token', async () => {
    const { calls, stub } = stubWith();
    const lines: string[] = [];

    const status = await joinTricount({
      credsPath,
      tokensPath,
      confirm: true,
      fetch: stub,
      log: (line) => lines.push(line),
    });

    expect(status).toBe(200);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url.endsWith('/v1/session-registry-installation')).toBe(true);
    const join = calls[1];
    expect(join?.method).toBe('POST');
    expect(join?.url.endsWith(`/v1/user/${FAKE_USER}/registry-synchronization`)).toBe(true);
    expect(JSON.parse(String(join?.init?.body))).toEqual({
      all_registry_active: [{ public_identifier_token: FAKE_TOKEN }],
      all_registry_archived: [],
      all_registry_deleted: [],
    });
    const headers = (join?.init?.headers ?? {}) as Record<string, string>;
    expect(headers['X-Bunq-Client-Authentication']).toBe(FAKE_SESSION);
    expect(lines).toContain('join: HTTP 200');
    for (const line of lines) expectNoSecret(line);
  });

  it('sends nothing without confirm', async () => {
    const { calls, stub } = stubWith();
    const lines: string[] = [];

    const status = await joinTricount({
      credsPath,
      tokensPath,
      confirm: false,
      fetch: stub,
      log: (line) => lines.push(line),
    });

    expect(status).toBe(0);
    expect(calls).toHaveLength(0);
    expect(lines).toEqual([
      'Dry run: nothing sent. Run again with --confirm to join the tricount with the production installation.',
    ]);
  });

  it.each([
    ['no share token', 'TRICOUNT_ALLOWED_TOKENS=\n'],
    ['two share tokens', `TRICOUNT_ALLOWED_TOKENS=${FAKE_TOKEN},tOTHER456\n`],
  ])('refuses a tokens file with %s and sends nothing', async (_name, content) => {
    writeFileSync(tokensPath, content);
    const { calls, stub } = stubWith();

    const failure = await joinTricount({
      credsPath,
      tokensPath,
      confirm: true,
      fetch: stub,
      log: () => {},
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('must hold exactly one share token');
    expectNoSecret((failure as Error).message);
    expect(calls).toHaveLength(0);
  });

  it('refuses a creds file without the device token and sends nothing', async () => {
    writeFileSync(credsPath, `TRICOUNT_APP_ID=${FAKE_APP}\n`);
    const { calls, stub } = stubWith();

    const failure = await joinTricount({
      credsPath,
      tokensPath,
      confirm: true,
      fetch: stub,
      log: () => {},
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain(
      'Missing TRICOUNT_APP_ID or TRICOUNT_DEVICE_TOKEN',
    );
    expectNoSecret((failure as Error).message);
    expect(calls).toHaveLength(0);
  });

  it('throws the status when the join is refused and leaks nothing', async () => {
    const { stub } = stubWith(403);
    const lines: string[] = [];

    const failure = await joinTricount({
      credsPath,
      tokensPath,
      confirm: true,
      fetch: stub,
      log: (line) => lines.push(line),
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe('Join request failed: HTTP 403');
    expectNoSecret((failure as Error).message);
    for (const line of lines) expectNoSecret(line);
  });
});
