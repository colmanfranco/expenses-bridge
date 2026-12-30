import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { capture, redactEnvelope, summarizeRegistry } from '../../scripts/capture.ts';
import { DEFAULT_USER_AGENT, register } from '../../scripts/register.ts';
import { DEFAULT_USER_AGENT as SERVER_USER_AGENT } from '../../server/config.ts';
import { isoToMs, nowMs } from '../../shared/clock.ts';
import { snapshotSchema } from '../../shared/snapshot.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

type Call = { url: string; init: RequestInit | undefined };

const REGISTER_OK = {
  Response: [
    { Token: { token: 'SESSION-FAKE-333' } },
    { UserPerson: { id: 42 } },
    { TokenDevice: { token: 'DEVICE-FAKE-222' } },
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function recordingStub(answer: (call: Call) => Response) {
  const calls: Call[] = [];
  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init };
    calls.push(call);
    return answer(call);
  }) as typeof fetch;
  return { calls, stub };
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eb-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function mode(path: string): number {
  return statSync(path).mode & 0o777;
}

describe('register', () => {
  it('writes a mode-600 credentials file, sends no auth header and logs no secret', async () => {
    const outPath = join(dir, 'private', 'creds.env');
    const { calls, stub } = recordingStub(() => json(REGISTER_OK));
    const lines: string[] = [];

    await register({
      outPath,
      userAgent: 'ua/1',
      fetch: stub,
      log: (line) => lines.push(line),
    });

    expect(mode(outPath)).toBe(0o600);
    const text = readFileSync(outPath, 'utf8');
    expect(text).toContain('TRICOUNT_APP_ID=');
    expect(text).toContain('TRICOUNT_DEVICE_TOKEN=DEVICE-FAKE-222');
    expect(text).not.toContain('PRIVATE KEY');
    expect(text).not.toContain('PENDING');

    expect(calls).toHaveLength(1);
    const headers = (calls[0]?.init?.headers ?? {}) as Record<string, string>;
    expect(Object.keys(headers).map((name) => name.toLowerCase())).not.toContain(
      'x-bunq-client-authentication',
    );
    expect(headers['User-Agent']).toBe('ua/1');
    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, string>;
    expect(body.client_public_key?.startsWith('-----BEGIN RSA PUBLIC KEY-----')).toBe(true);
    expect(body.app_installation_uuid).toBe(headers['app-id']);

    const appId = parseEnv(text).TRICOUNT_APP_ID ?? '';
    expect(appId).not.toBe('');
    const logged = lines.join('\n');
    expect(logged).not.toContain(appId);
    expect(logged).not.toContain('DEVICE-FAKE-222');
    expect(logged).not.toContain('SESSION-FAKE-333');
    expect(logged).not.toContain('BEGIN RSA');
    expect(logged).toContain(outPath);
    expect(logged).toContain('TRICOUNT_APP_ID');
    expect(logged).toContain('TRICOUNT_DEVICE_TOKEN');
  });

  it('refuses to run when the file exists, with zero network calls', async () => {
    const outPath = join(dir, 'creds.env');
    const { calls, stub } = recordingStub(() => json(REGISTER_OK));
    const options = { outPath, userAgent: 'ua/1', fetch: stub, log: () => {} };

    await register(options);
    const before = readFileSync(outPath, 'utf8');
    expect(calls).toHaveLength(1);

    await expect(register(options)).rejects.toThrow();
    expect(calls).toHaveLength(1);
    expect(readFileSync(outPath, 'utf8')).toBe(before);
  });

  it('removes its PENDING file when the registration fails', async () => {
    const outPath = join(dir, 'creds.env');
    const { stub } = recordingStub(() =>
      json({ Error: [{ error_description: 'something broke' }] }, 500),
    );
    const lines: string[] = [];

    await expect(
      register({ outPath, userAgent: 'ua/1', fetch: stub, log: (line) => lines.push(line) }),
    ).rejects.toThrow();

    expect(existsSync(outPath)).toBe(false);
    expect(lines.join('\n')).toContain('HTTP 500');
    expect(lines.join('\n')).toContain('run the registration again');
    expect(lines.join('\n')).not.toContain(`delete ${outPath}`);
  });

  it('removes its PENDING file when the answer has no device token', async () => {
    const outPath = join(dir, 'creds.env');
    const { stub } = recordingStub(() => json({ Response: [{ Token: { token: 'S' } }] }));

    await expect(
      register({ outPath, userAgent: 'ua/1', fetch: stub, log: () => {} }),
    ).rejects.toThrow('no device token');

    expect(existsSync(outPath)).toBe(false);
  });

  it('removes its PENDING file when the request throws, so a second run registers', async () => {
    const outPath = join(dir, 'creds.env');
    const failing = (async () => {
      throw new Error('network down');
    }) as typeof fetch;
    const first: string[] = [];

    await expect(
      register({ outPath, userAgent: 'ua/1', fetch: failing, log: (line) => first.push(line) }),
    ).rejects.toThrow('network down');

    expect(first.join('\n')).toContain('network down');
    expect(existsSync(outPath)).toBe(false);

    const { calls, stub } = recordingStub(() => json(REGISTER_OK));
    await register({ outPath, userAgent: 'ua/1', fetch: stub, log: () => {} });

    expect(calls).toHaveLength(1);
    expect(readFileSync(outPath, 'utf8')).toContain('TRICOUNT_DEVICE_TOKEN=DEVICE-FAKE-222');
  });

  it('calls a PENDING file left by a killed run an incomplete registration', async () => {
    const outPath = join(dir, 'creds.env');
    writeFileSync(outPath, '# PENDING registration started 2026-12-30T00:00:00Z\n');
    const { calls, stub } = recordingStub(() => json(REGISTER_OK));
    const lines: string[] = [];

    await expect(
      register({ outPath, userAgent: 'ua/1', fetch: stub, log: (line) => lines.push(line) }),
    ).rejects.toThrow();

    expect(calls).toHaveLength(0);
    expect(existsSync(outPath)).toBe(true);
    expect(lines.join('\n')).toContain('incomplete registration');
    expect(lines.join('\n')).not.toContain('keep that file');
  });

  it('keeps the keep-it advice for a file that holds credentials', async () => {
    const outPath = join(dir, 'creds.env');
    const { stub } = recordingStub(() => json(REGISTER_OK));
    await register({ outPath, userAgent: 'ua/1', fetch: stub, log: () => {} });
    const lines: string[] = [];

    await expect(
      register({ outPath, userAgent: 'ua/1', fetch: stub, log: (line) => lines.push(line) }),
    ).rejects.toThrow();

    expect(lines.join('\n')).toContain('keep that file');
    expect(lines.join('\n')).not.toContain('incomplete registration');
  });

  it('keeps the default User-Agent in sync with the server config', () => {
    expect(DEFAULT_USER_AGENT).toBe(SERVER_USER_AGENT);
  });
});

describe('register then capture (stub upstream)', () => {
  const ALLOWED = 'tSYNTH12345';

  async function registered(): Promise<string> {
    const credsPath = join(dir, 'tricount-creds.dev.env');
    await register({
      outPath: credsPath,
      userAgent: 'ua/1',
      fetch: recordingStub(() => json(REGISTER_OK)).stub,
      log: () => {},
    });
    appendFileSync(credsPath, `TRICOUNT_ALLOWED_TOKENS=${ALLOWED}\n`);
    return credsPath;
  }

  function captureStub() {
    return recordingStub((call) =>
      call.init?.method === 'POST'
        ? json({
            Response: [
              { Token: { token: 'SESSION-FAKE-333' } },
              { UserPerson: { id: 42, session_timeout: 604800 } },
            ],
          })
        : json({ Response: [{ Registry: syntheticRegistry }], Pagination: { future_url: null } }),
    );
  }

  it('turns the credentials file into redacted files and an aggregate-only summary', async () => {
    const credsPath = await registered();
    const appId = parseEnv(readFileSync(credsPath, 'utf8')).TRICOUNT_APP_ID ?? '';
    const outDir = join(dir, 'out');
    const { calls, stub } = captureStub();
    const lines: string[] = [];

    await capture({
      credsPath,
      outDir,
      fetch: stub,
      log: (line) => lines.push(line),
      now: () => isoToMs('2026-12-29T10:00:00.000Z'),
    });

    expect(calls).toHaveLength(2);
    expect(readdirSync(outDir).sort()).toEqual([
      'candidates.json',
      'capture-summary.json',
      'registry.raw.json',
      'snapshot.json',
    ]);
    for (const name of readdirSync(outDir)) expect(mode(join(outDir, name))).toBe(0o600);

    const snapshot = JSON.parse(readFileSync(join(outDir, 'snapshot.json'), 'utf8'));
    expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.fetchedAt).toBe('2026-12-29T10:00:00.000Z');

    const raw = readFileSync(join(outDir, 'registry.raw.json'), 'utf8');
    for (const forbidden of ['pointer', '@example.invalid', 'attachment']) {
      expect(raw).not.toContain(forbidden);
    }

    const summaryText = readFileSync(join(outDir, 'capture-summary.json'), 'utf8');
    const everything = `${summaryText}\n${lines.join('\n')}`;
    const descriptions = syntheticRegistry.all_registry_entry.map(
      (wrapper) => wrapper.RegistryEntry.description,
    );
    const uuids = [
      ...syntheticRegistry.memberships.map((wrapper) => wrapper.RegistryMembership.uuid),
      ...syntheticRegistry.all_registry_entry.map((wrapper) => wrapper.RegistryEntry.uuid),
    ].filter((uuid): uuid is string => typeof uuid === 'string');
    for (const secret of [
      ...descriptions,
      ...uuids,
      'Persona A',
      'Persona B',
      ALLOWED,
      'DEVICE-FAKE-222',
      'SESSION-FAKE-333',
      appId,
    ]) {
      expect(everything).not.toContain(secret);
    }

    const summary = JSON.parse(summaryText);
    expect(summary.paginationKeys).toContain('future_url');

    // Hand-computed from the fixture under the normalizer rules (NORMAL, EUR, uuid, date, amount):
    // ACTIVE: e-01 39500 + e-02 50700 + e-03 -1550 + e-11 2500 + e-12 350 + e-13 350 = 91850 over 6.
    // The USD row (e-09) and the entry without a uuid contribute nothing to any set.
    // ACTIVE+SETTLED adds e-07 (3000); NOT_INACTIVE also adds the WEIRD row e-08 (1200).
    expect(summary.candidates.ACTIVE).toEqual({ spendingMinor: 91_850, expenseCount: 6 });
    expect(summary.candidates['ACTIVE+SETTLED']).toEqual({
      spendingMinor: 94_850,
      expenseCount: 7,
    });
    expect(summary.candidates.NOT_INACTIVE).toEqual({ spendingMinor: 96_050, expenseCount: 8 });
    expect(JSON.parse(readFileSync(join(outDir, 'candidates.json'), 'utf8')).candidates).toEqual(
      summary.candidates,
    );
  });

  it('fails without a share token or credentials, naming only variable names', async () => {
    const credsPath = join(dir, 'no-token.env');
    appendFileSync(credsPath, 'TRICOUNT_APP_ID=a\nTRICOUNT_DEVICE_TOKEN=b\n');
    const { calls, stub } = captureStub();
    const options = {
      credsPath,
      outDir: join(dir, 'out'),
      fetch: stub,
      log: () => {},
      now: nowMs,
    };
    await expect(capture(options)).rejects.toThrow('TRICOUNT_ALLOWED_TOKENS');

    appendFileSync(credsPath, 'TRICOUNT_ALLOWED_TOKENS=tSYNTH12345\n');
    const missing = join(dir, 'no-device.env');
    appendFileSync(missing, 'TRICOUNT_ALLOWED_TOKENS=tSYNTH12345\n');
    await expect(capture({ ...options, credsPath: missing })).rejects.toThrow(
      'TRICOUNT_DEVICE_TOKEN',
    );
    expect(calls).toHaveLength(0);
  });
});

describe('summarizeRegistry and redactEnvelope', () => {
  it('counts the fixture without exposing identifying values', () => {
    const summary = summarizeRegistry(
      { Response: [{ Registry: syntheticRegistry }] },
      'tSYNTH12345',
    );
    expect(summary.entryCount).toBe(13);
    expect(summary.registryCurrency).toBe('EUR');
    expect(summary.tokenLength).toBe(11);
    expect(summary.tokenMatchesPattern).toBe(true);
    expect(summary.typeTransactionCounts).toEqual({ NORMAL: 11, INCOME: 1, BALANCE: 1 });
    expect(summary.ownerShapeCounts).toEqual({ flat: 12, nested: 1, missing: 0 });
    expect(summary.uuidPresentCount).toBe(12);
    expect(summary.membersWithRealDisplayName).toBe(2);
    expect(summary.dateFormatAllMatch).toBe(true);
    expect(summary.minDate).toBe('2026-11-30');
    expect(summary.maxDate).toBe('2026-12-11');
    expect(summary.nearMidnight.length).toBeLessThanOrEqual(4);
    expect(summary.nearMidnight[0]).toEqual({
      date: '2026-11-30 23:59:59.000000',
      amountValue: '-395.00',
    });
  });

  it('removes pointer, attachment, attachments and gallery at any depth without mutating', () => {
    const input = {
      a: [{ pointer: 1, keep: { gallery: [], attachments: [], attachment: 1, ok: 2 } }],
    };
    expect(redactEnvelope(input)).toEqual({ a: [{ keep: { ok: 2 } }] });
    expect(input.a[0]?.pointer).toBe(1);
  });
});
