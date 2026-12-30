import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runSpike, type SpikeOptions } from '../../scripts/spike-write.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';

type Obj = Record<string, unknown>;
type Call = { method: string; url: string; body: string | undefined; auth: string | null };
type Limit = { status: number; headers?: Record<string, string> } | null;

const SPIKE_TOKEN = 'tSPIKE123456';
const PROD_TOKEN = 'tPROD1234567';
const TITLE = 'SPIKE prueba';
const SESSION = 'SESSION-FAKE-333';
const CATEGORIES = new Set(['UNCATEGORIZED', 'GROCERIES', 'TRANSPORT', 'OTHER', 'ENTERTAINMENT']);
const ENTRY_PATH = /\/v1\/user\/42\/registry\/([^/]+)\/registry-entry\/([^/]+)$/;

const JOIN_BODY = `{"all_registry_active":[{"public_identifier_token":"${SPIKE_TOKEN}"}],"all_registry_archived":[],"all_registry_deleted":[]}`;

function json(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

type StubOptions = {
  title?: string;
  withoutSettled?: boolean;
  requireJoin?: boolean;
  damageAmount?: boolean;
  limit?: (put: { count: number }) => Limit;
};

// A stub Tricount routed by URL and method. The registry lives in memory and PUT mutates it.
function makeUpstream(options: StubOptions = {}) {
  const registry = structuredClone(syntheticRegistry) as unknown as Obj;
  registry.title = options.title ?? TITLE;
  const wrappers = registry.all_registry_entry as { RegistryEntry: Obj }[];
  if (options.withoutSettled) {
    registry.all_registry_entry = wrappers.filter((w) => w.RegistryEntry.status !== 'SETTLED');
  }
  const entries = () =>
    (registry.all_registry_entry as { RegistryEntry: Obj }[]).map((w) => w.RegistryEntry);
  const calls: Call[] = [];
  let joined = !options.requireJoin;
  let puts = 0;

  const stub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const auth = new Headers(init?.headers).get('x-bunq-client-authentication');
    calls.push({ method, url, body: init?.body as string | undefined, auth });
    await Promise.resolve();
    if (method === 'POST' && url.endsWith('/v1/session-registry-installation')) {
      return json(200, {
        Response: [
          { Token: { token: SESSION } },
          { UserPerson: { id: 42, session_timeout: 604800 } },
        ],
      });
    }
    if (method === 'POST' && url.endsWith('/registry-synchronization')) {
      joined = true;
      return json(200, { Response: [{ Id: { id: 1 } }] });
    }
    if (method === 'GET' && url.includes('/registry?')) {
      const token = new URL(url).searchParams.get('public_identifier_token');
      return json(200, { Response: token === SPIKE_TOKEN ? [{ Registry: registry }] : [] });
    }
    const target = method === 'PUT' ? ENTRY_PATH.exec(url) : null;
    if (target === null) return json(404, { Error: [{ error_description: 'no route' }] });
    puts += 1;
    const limited = options.limit?.({ count: puts });
    if (limited)
      return json(limited.status, { Error: [{ error_description: 'slow down' }] }, limited.headers);
    if (auth !== SESSION || !joined) {
      return json(403, { Error: [{ error_description: 'Insufficient authentication.' }] });
    }
    const [, registryId = '', entryId = ''] = target;
    if (!/^\d+$/.test(registryId) || !/^\d+$/.test(entryId) || Number(registryId) !== registry.id) {
      return json(404, { Error: [{ error_description: 'not found' }] });
    }
    const entry = entries().find((candidate) => candidate.id === Number(entryId));
    if (entry === undefined) return json(404, { Error: [{ error_description: 'not found' }] });
    const body = JSON.parse(String(init?.body)) as Obj;
    if ('category' in body && !CATEGORIES.has(String(body.category))) {
      return json(400, { Error: [{ error_description: 'Invalid category' }] });
    }
    if ('category' in body) entry.category = body.category;
    if ('category_custom' in body) entry.category_custom = body.category_custom;
    entry.updated = `t${puts}`;
    if (options.damageAmount) entry.amount = { value: '-1.00', currency: 'EUR' };
    return json(200, { Response: [{ Id: { id: entry.id } }] });
  }) as typeof fetch;

  return { stub, calls, registry, entries, puts: () => calls.filter((c) => c.method === 'PUT') };
}

function wrote(calls: Call[]): Call[] {
  return calls.filter(
    (call) => call.method === 'PUT' || call.url.endsWith('/registry-synchronization'),
  );
}

describe('runSpike', () => {
  let dir: string;
  let lines: string[];
  let sleeps: number[];
  let clock: number;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'eb-spike-'));
    lines = [];
    sleeps = [];
    clock = 1_000_000;
    writeFileSync(
      join(dir, 'dev.env'),
      'TRICOUNT_APP_ID=APPID-FAKE-111\nTRICOUNT_DEVICE_TOKEN=DEVICE-FAKE-222\nTRICOUNT_ALLOWED_TOKENS=tDEV123456789\n',
    );
    writeFileSync(join(dir, 'spike.env'), `TRICOUNT_SPIKE_TOKEN=${SPIKE_TOKEN}\n`);
    writeFileSync(join(dir, 'prod.env'), `TRICOUNT_ALLOWED_TOKENS=${PROD_TOKEN}\n`);
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const options = (
    step: 'shape' | 'rate',
    upstream: typeof fetch,
    extra: Partial<SpikeOptions> = {},
  ) =>
    ({
      step,
      credsPath: join(dir, 'dev.env'),
      spikePath: join(dir, 'spike.env'),
      prodPath: join(dir, 'prod.env'),
      outDir: join(dir, 'out'),
      fetch: upstream,
      log: (line: string) => {
        lines.push(line);
      },
      now: () => clock,
      sleep: async (ms: number) => {
        sleeps.push(ms);
        clock += ms;
      },
      ...extra,
    }) satisfies SpikeOptions;

  describe('shape step', () => {
    it('verifies the category-only write end to end through the production edit call', async () => {
      const up = makeUpstream();
      const summary = await runSpike(options('shape', up.stub));
      const shape = summary.shape;
      expect(shape?.completed).toBe(true);
      expect(shape?.registryIdIsInteger).toBe(true);
      expect(shape?.entryIdsAreIntegers).toBe(true);
      expect(shape?.categoryWrite?.status).toBe(200);
      expect(shape?.categoryWrite?.categoryApplied).toBe(true);
      expect(shape?.categoryWrite?.changedKeys).toEqual(['updated']);
      expect(shape?.categoryOnlyVerified).toBe(true);
      expect(shape?.joinRequired).toBe(false);
      expect(shape?.customStored).toBe(true);
      expect(shape?.customClearedByEmptyString).toBe(true);
      expect(shape?.uncategorized).toEqual({ category: 'UNCATEGORIZED', customEmpty: true });
      expect(up.calls.some((call) => call.url.endsWith('/registry-synchronization'))).toBe(false);
    });

    it('stores the 40-code-point multibyte custom text as sent', async () => {
      const summary = await runSpike(options('shape', makeUpstream().stub));
      expect(summary.shape?.custom40Multibyte).toEqual({ status: 200, storedEqualsSent: true });
      expect(summary.shape?.custom40).toEqual({ status: 200, storedEqualsSent: true });
      expect(summary.shape?.custom80?.storedEqualsSent).toBe(true);
      expect(summary.shape?.customEmoji?.storedEqualsSent).toBe(true);
      expect(summary.shape?.customAccents?.storedEqualsSent).toBe(true);
      expect(summary.shape?.firstRejectedLength).toBeNull();
    });

    it('writes the SETTLED entry and restores its original pair', async () => {
      const up = makeUpstream();
      const summary = await runSpike(options('shape', up.stub));
      expect(summary.shape?.settledWrite).toEqual({ status: 200, applied: true });
      const settled = up.entries().find((entry) => entry.status === 'SETTLED');
      expect([settled?.category, settled?.category_custom]).toEqual(['UNCATEGORIZED', '']);
    });

    it('records settledWrite unmeasured, and writes no non-ACTIVE entry, without a SETTLED entry', async () => {
      const up = makeUpstream({ withoutSettled: true });
      const summary = await runSpike(options('shape', up.stub));
      expect(summary.shape?.settledWrite).toBe('unmeasured');
      for (const put of up.puts()) {
        const id = Number(ENTRY_PATH.exec(put.url)?.[2]);
        if (!Number.isSafeInteger(id) || id === 999999999) continue;
        expect(up.entries().find((entry) => entry.id === id)?.status).toBe('ACTIVE');
      }
    });

    it('sends every PUT body with exactly category and category_custom', async () => {
      const up = makeUpstream();
      await runSpike(options('shape', up.stub));
      expect(up.puts().length).toBeGreaterThan(10);
      for (const put of up.puts()) {
        expect(Object.keys(JSON.parse(put.body ?? '{}')).sort()).toEqual([
          'category',
          'category_custom',
        ]);
      }
    });

    it('uses integers in every PUT path except the two uuid probes', async () => {
      const up = makeUpstream();
      await runSpike(options('shape', up.stub));
      const nonInteger = up.puts().filter((put) => {
        const match = ENTRY_PATH.exec(put.url);
        return !(/^\d+$/.test(match?.[1] ?? '') && /^\d+$/.test(match?.[2] ?? ''));
      });
      expect(nonInteger).toHaveLength(2);
    });

    it('pauses 3 s between calls', async () => {
      await runSpike(options('shape', makeUpstream().stub));
      expect(sleeps.length).toBeGreaterThan(20);
      expect(sleeps.every((ms) => ms === 3000)).toBe(true);
    });

    it('leaks nothing identifying in any log line, the summary text or the file', async () => {
      const up = makeUpstream();
      const summary = await runSpike(options('shape', up.stub));
      const text = [
        ...lines,
        JSON.stringify(summary),
        readFileSync(join(dir, 'out', 'spike-summary.json'), 'utf8'),
      ].join('\n');
      const members = (syntheticRegistry.memberships as { RegistryMembership: Obj }[]).flatMap(
        (m) => [m.RegistryMembership.uuid, (m.RegistryMembership.alias as Obj).display_name],
      );
      const forbidden = [
        SPIKE_TOKEN,
        PROD_TOKEN,
        TITLE,
        'APPID-FAKE-111',
        'DEVICE-FAKE-222',
        SESSION,
        syntheticRegistry.uuid,
        '999999999',
        ...syntheticRegistry.all_registry_entry.flatMap((wrapper) => [
          wrapper.RegistryEntry.description,
          wrapper.RegistryEntry.uuid,
        ]),
        ...members,
      ].filter((value): value is string => typeof value === 'string' && value !== '');
      for (const value of forbidden) expect(text).not.toContain(value);
    });

    it('writes the summary to a 0600 file in a 0700 directory and merges earlier results', async () => {
      const path = join(dir, 'out', 'spike-summary.json');
      await runSpike(options('shape', makeUpstream().stub));
      const first = JSON.parse(readFileSync(path, 'utf8')) as Obj;
      writeFileSync(path, JSON.stringify({ ...first, rate: { verdict: 'GO-BULK' } }));
      await runSpike(options('shape', makeUpstream().stub));
      const merged = JSON.parse(readFileSync(path, 'utf8')) as Obj;
      expect(Object.keys(merged).sort()).toEqual(['rate', 'shape']);
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(statSync(join(dir, 'out')).mode & 0o777).toBe(0o700);
    });

    it('records join required and sends the exact join body when writes are refused until a join', async () => {
      const up = makeUpstream({ requireJoin: true });
      const summary = await runSpike(options('shape', up.stub));
      const joins = up.calls.filter((call) => call.url.endsWith('/registry-synchronization'));
      expect(joins).toHaveLength(1);
      expect(joins[0]?.method).toBe('POST');
      expect(joins[0]?.body).toBe(JOIN_BODY);
      expect(summary.shape?.joinRequired).toBe(true);
      expect(summary.shape?.joinStatus).toBe(200);
      expect(summary.shape?.categoryOnlyVerified).toBe(true);
    });

    it('does not verify category-only when the write changes another field of the entry', async () => {
      const summary = await runSpike(options('shape', makeUpstream({ damageAmount: true }).stub));
      expect(summary.shape?.categoryWrite?.changedKeys).toEqual(['amount', 'updated']);
      expect(summary.shape?.categoryOnlyVerified).toBe(false);
    });

    it('stops at the first 429 and records the step and the elapsed time', async () => {
      const up = makeUpstream({ limit: ({ count }) => (count === 3 ? { status: 429 } : null) });
      const summary = await runSpike(options('shape', up.stub));
      expect(summary.shape?.completed).toBe(false);
      expect(summary.shape?.rateLimited?.step).toEqual(expect.any(String));
      expect(summary.shape?.rateLimited?.elapsedMs).toBeGreaterThan(0);
      expect(up.puts()).toHaveLength(3);
    });
  });

  describe('refusals before any write', () => {
    it('refuses a token that is in the production allowlist, with zero fetch calls', async () => {
      writeFileSync(
        join(dir, 'prod.env'),
        `TRICOUNT_ALLOWED_TOKENS=${PROD_TOKEN},${SPIKE_TOKEN}\n`,
      );
      const up = makeUpstream();
      const run = runSpike(options('shape', up.stub));
      await expect(run).rejects.toThrow(/TRICOUNT_ALLOWED_TOKENS/);
      await expect(run).rejects.not.toThrow(SPIKE_TOKEN);
      expect(up.calls).toHaveLength(0);
    });

    it('refuses a token that is in the dev creds allowlist, with zero fetch calls', async () => {
      writeFileSync(
        join(dir, 'dev.env'),
        `TRICOUNT_APP_ID=a\nTRICOUNT_DEVICE_TOKEN=b\nTRICOUNT_ALLOWED_TOKENS=${SPIKE_TOKEN}\n`,
      );
      const up = makeUpstream();
      await expect(runSpike(options('shape', up.stub))).rejects.toThrow(/TRICOUNT_ALLOWED_TOKENS/);
      expect(up.calls).toHaveLength(0);
    });

    it('refuses a creds path equal to the production path, with zero fetch calls', async () => {
      const up = makeUpstream();
      await expect(
        runSpike(options('shape', up.stub, { credsPath: join(dir, 'prod.env') })),
      ).rejects.toThrow(/production creds file/);
      expect(up.calls).toHaveLength(0);
    });

    it('refuses a missing or malformed spike token, with zero fetch calls', async () => {
      const up = makeUpstream();
      writeFileSync(join(dir, 'spike.env'), 'OTHER=1\n');
      await expect(runSpike(options('shape', up.stub))).rejects.toThrow(/TRICOUNT_SPIKE_TOKEN/);
      writeFileSync(join(dir, 'spike.env'), 'TRICOUNT_SPIKE_TOKEN=not a token\n');
      await expect(runSpike(options('shape', up.stub))).rejects.toThrow(/token pattern/);
      expect(up.calls).toHaveLength(0);
    });

    it('refuses a registry title without the SPIKE marker, with no PUT and no join', async () => {
      const up = makeUpstream({ title: 'Casa' });
      await expect(runSpike(options('shape', up.stub))).rejects.toThrow(/SPIKE/);
      expect(wrote(up.calls)).toHaveLength(0);
    });
  });
});
