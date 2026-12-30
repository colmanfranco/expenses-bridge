import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { readAllowedTokens, readCredentials } from '../server/config.ts';
import { type EntryIndex, indexRegistry } from '../server/project.ts';
import {
  fetchRegistry,
  login,
  putRegistryEntry,
  registryEntryUrl,
  type Session,
  TRICOUNT_BASE,
  UpstreamError,
  upstreamHeaders,
} from '../server/upstream.ts';
import { nowMs } from '../shared/clock.ts';
import { TOKEN_PATTERN } from '../shared/token.ts';

// User-run write spike (D-19): measures the category edit call against a THROWAWAY tricount with the
// DEV installation. It refuses, before any PUT, every target that could be the real tricount. The
// join call (registry-synchronization) lives here and nowhere under server/, api/, shared/ or src/
// (D-15). Console output and .private/spike-summary.json hold aggregates only: statuses, counts,
// booleans, enum values, key names and milliseconds. Never the token, the title, a description, a
// member name, a uuid, an amount or a numeric id (Phase 1 D-14).

type Obj = Record<string, unknown>;
type Step = 'shape' | 'rate';

type Write = { status: number; storedEqualsSent: boolean };
type ErrorShape = { status: number; bodyKeys: string[] };

export type ShapeResult = {
  completed: boolean;
  rateLimited?: { step: string; elapsedMs: number };
  registryIdIsInteger?: boolean;
  entryIdsAreIntegers?: boolean;
  uuidPresent?: boolean;
  categoryPairs?: Record<string, number>;
  categoryWrite?: { status: number; categoryApplied: boolean; changedKeys: string[] };
  categoryOnlyVerified?: boolean;
  joinRequired?: boolean;
  joinStatus?: number | null;
  uuidInPath?: { entryUuid: number; registryUuid: number | null };
  customStored?: boolean;
  customClearedByEmptyString?: boolean;
  customClearedBy?: 'omitted' | 'null' | 'none';
  uncategorized?: { category: string; customEmpty: boolean };
  custom40?: Write;
  custom80?: Write;
  customEmoji?: Write;
  customAccents?: Write;
  custom40Multibyte?: Write;
  firstRejectedLength?: number | null;
  settledWrite?: { status: number; applied: boolean } | 'unmeasured';
  errors?: { unknownEntry: ErrorShape; invalidCategory: ErrorShape; badSession: ErrorShape };
};

type RateGroup = { gapMs: number; planned: number; ok: number; rateLimited: boolean };

export type RateResult = {
  groups: RateGroup[];
  rateLimit: {
    gapMs: number;
    indexInGroup: number;
    callsSinceStart: number;
    elapsedMs: number;
    onRead: boolean;
    retryAfterPresent: boolean;
    retryAfterSeconds: number | null;
  } | null;
  probes: { offsetMs: number; ok: boolean }[];
  lockoutMs: number | null;
  slowGroup: (RateGroup & { rateLimitedCount: number }) | null;
  categoryOnlyVerified: boolean;
  recommended: { WRITE_GAP_MS: number | null; WRITE_LOCKOUT_MS: number };
  verdict: 'GO-BULK' | 'GO-SINGLE' | 'NO-GO';
  leftMidToggle: boolean;
};

export type SpikeSummary = { shape?: ShapeResult; rate?: RateResult };

export type SpikeOptions = {
  step: Step;
  credsPath: string;
  spikePath: string;
  prodPath: string;
  outDir: string;
  fetch: typeof fetch;
  log: (line: string) => void;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

const MARKER = 'SPIKE';
const SHAPE_PAUSE_MS = 3000;
const ENUM_PATTERN = /^[A-Z][A-Z_]{0,39}$/;
const OTHER_SHAPE = '(other-shape)';

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function bump(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

// Enum values only: free text must never reach the summary, whatever field it sits in.
function enumOnly(value: unknown): string {
  return typeof value === 'string' && ENUM_PATTERN.test(value) ? value : OTHER_SHAPE;
}

function codePoints(text: string): number {
  return [...text].length;
}

// The raw registry entries by uuid, from the same wrapper shape projectRegistry reads.
function rawEntries(registry: unknown): Map<string, Obj> {
  const out = new Map<string, Obj>();
  const list = isObj(registry) ? registry.all_registry_entry : undefined;
  if (!Array.isArray(list)) return out;
  for (const wrapper of list) {
    if (!isObj(wrapper)) continue;
    const value = wrapper.RegistryEntry;
    if (isObj(value) && str(value.uuid) !== '') out.set(str(value.uuid), value);
  }
  return out;
}

type Picked = { uuid: string; id: number };

// A, B, C: the three lowest integer ids among NORMAL, ACTIVE entries that carry no category yet.
// S: the lowest integer id among NORMAL SETTLED entries, when there is one.
function pickEntries(
  registry: unknown,
  index: EntryIndex,
): { writable: Picked[]; settled: Picked | null } {
  const raw = rawEntries(registry);
  const writable: Picked[] = [];
  const settled: Picked[] = [];
  for (const [uuid, entry] of index.entries) {
    if (entry.type !== 'NORMAL') continue;
    const fields = raw.get(uuid) ?? {};
    const blank =
      (fields.category === undefined ||
        fields.category === null ||
        fields.category === '' ||
        fields.category === 'UNCATEGORIZED') &&
      str(fields.category_custom) === '';
    if (entry.status === 'ACTIVE' && blank) writable.push({ uuid, id: entry.id });
    if (entry.status === 'SETTLED') settled.push({ uuid, id: entry.id });
  }
  const byId = (a: Picked, b: Picked) => a.id - b.id;
  return { writable: writable.sort(byId), settled: settled.sort(byId)[0] ?? null };
}

type Client = {
  fetch: typeof fetch;
  lastStatus(): number;
  lastRetryAfter(): string | null;
};

// Records the status and Retry-After of the last answer, and pauses before every call but the first
// when a pause is set, so the shape steps do not spend the budget the rate step measures.
function makeClient(base: typeof fetch, sleep: (ms: number) => Promise<void>, pauseMs: number) {
  let calls = 0;
  let status = 0;
  let retryAfter: string | null = null;
  const client: Client = {
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (calls > 0 && pauseMs > 0) await sleep(pauseMs);
      calls += 1;
      const response = await base(input, init);
      status = response.status;
      retryAfter = response.headers.get('retry-after');
      return response;
    }) as typeof fetch,
    lastStatus: () => status,
    lastRetryAfter: () => retryAfter,
  };
  return client;
}

function writePrivate(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}

function readSummary(path: string): SpikeSummary {
  if (!existsSync(path)) return {};
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return isObj(parsed) ? (parsed as SpikeSummary) : {};
  } catch {
    return {};
  }
}

// Safety gates, all before any upstream call. Messages name the rule and the path, never a value.
function readTarget(opts: SpikeOptions) {
  if (resolve(opts.credsPath) === resolve(opts.prodPath)) {
    throw new Error(
      `Refused: the creds file is the production creds file (${opts.prodPath}); use the dev installation`,
    );
  }
  const spike = parseEnv(readFileSync(opts.spikePath, 'utf8'));
  const token = spike.TRICOUNT_SPIKE_TOKEN?.trim() ?? '';
  if (token === '') {
    throw new Error(`No spike token: add TRICOUNT_SPIKE_TOKEN=<token> to ${opts.spikePath}`);
  }
  if (!TOKEN_PATTERN.test(token)) {
    throw new Error(`TRICOUNT_SPIKE_TOKEN in ${opts.spikePath} does not match the token pattern`);
  }
  const creds = parseEnv(readFileSync(opts.credsPath, 'utf8'));
  const files = [opts.credsPath];
  if (existsSync(opts.prodPath)) files.push(opts.prodPath);
  for (const path of files) {
    const env = path === opts.credsPath ? creds : parseEnv(readFileSync(path, 'utf8'));
    if (readAllowedTokens(env).has(token)) {
      throw new Error(`Refused: the spike token is in TRICOUNT_ALLOWED_TOKENS of ${path}`);
    }
  }
  const credentials = readCredentials(creds);
  if (credentials === null) {
    throw new Error(`Missing TRICOUNT_APP_ID or TRICOUNT_DEVICE_TOKEN in ${opts.credsPath}`);
  }
  return { token, credentials };
}

class RateStop extends Error {
  step: string;

  constructor(step: string) {
    super('rate limited');
    this.step = step;
  }
}

async function errorShape(response: Response): Promise<ErrorShape> {
  let bodyKeys: string[] = [];
  try {
    const body: unknown = await response.json();
    if (isObj(body)) bodyKeys = Object.keys(body).sort();
  } catch {
    // an error body that is not JSON has no keys to record
  }
  return { status: response.status, bodyKeys };
}

async function runShape(
  opts: SpikeOptions,
  ctx: {
    token: string;
    credentials: NonNullable<ReturnType<typeof readCredentials>>;
    client: Client;
    session: Session;
    registry: unknown;
    index: EntryIndex;
  },
): Promise<ShapeResult> {
  const { token, credentials, client, index } = ctx;
  let { session } = ctx;
  const startedAt = opts.now();
  const result: ShapeResult = { completed: false };
  let stepName = 'setup';

  const read = async () => {
    const registry = await fetchRegistry(token, session, credentials, client.fetch);
    if (registry === null) throw new Error('The registry is gone: the spike token is unknown');
    return rawEntries(registry);
  };

  const write = async (id: number, category: string, custom: string): Promise<number> => {
    try {
      await putRegistryEntry(
        session,
        credentials,
        client.fetch,
        { registryId: index.registryId, entryId: id },
        { category, categoryCustom: custom },
      );
      return client.lastStatus();
    } catch (error) {
      if (error instanceof UpstreamError) {
        if (error.status === 429) throw new RateStop(stepName);
        return error.status;
      }
      throw error;
    }
  };

  // Script-local raw PUT for the probes that must not go through registryEntryUrl.
  const rawPut = async (url: string, auth: string, body: Obj): Promise<ErrorShape> => {
    const response = await client.fetch(url, {
      method: 'PUT',
      headers: upstreamHeaders(credentials, auth),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429) throw new RateStop(stepName);
    return errorShape(response);
  };

  const registryBase = `${TRICOUNT_BASE}/v1/user/${session.userId}/registry`;

  try {
    const picked = pickEntries(ctx.registry, index);
    const [a, b, c] = picked.writable;
    if (a === undefined || b === undefined || c === undefined) {
      throw new Error(
        'Need three NORMAL, ACTIVE uncategorized entries in the throwaway tricount: add more',
      );
    }

    // Step 1: shapes only.
    stepName = '1 shape';
    const raw = rawEntries(ctx.registry);
    const rawList = [...raw.values()];
    const registryObj = isObj(ctx.registry) ? ctx.registry : {};
    const categoryPairs: Record<string, number> = {};
    for (const entry of rawList) {
      if (typeof entry.category !== 'string') continue;
      bump(
        categoryPairs,
        `${enumOnly(entry.category)}|custom=${str(entry.category_custom) === '' ? 'no' : 'yes'}`,
      );
    }
    result.registryIdIsInteger = Number.isSafeInteger(registryObj.id);
    result.entryIdsAreIntegers = rawList.every((entry) => Number.isSafeInteger(entry.id));
    result.uuidPresent = index.entries.size > 0;
    result.categoryPairs = categoryPairs;
    opts.log(
      `step 1: registryIdIsInteger=${result.registryIdIsInteger} entryIdsAreIntegers=${result.entryIdsAreIntegers} categoryPairs=${Object.keys(categoryPairs).length}`,
    );

    // Steps 2 and 3: category-only write, with a join only when the first write is refused.
    stepName = '2 category write';
    const attempt = async () => {
      const before = (await read()).get(a.uuid) ?? {};
      const status = await write(a.id, 'GROCERIES', '');
      const after = (await read()).get(a.uuid) ?? {};
      const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
      const changedKeys = [...keys]
        .filter(
          (key) =>
            key !== 'category' &&
            key !== 'category_custom' &&
            JSON.stringify(before[key]) !== JSON.stringify(after[key]),
        )
        .sort();
      return {
        status,
        categoryApplied: after.category === 'GROCERIES' && str(after.category_custom) === '',
        changedKeys,
      };
    };
    let categoryWrite = await attempt();
    let joinRequired = false;
    let joinStatus: number | null = null;
    if (categoryWrite.status === 403 || categoryWrite.status === 404) {
      stepName = '3 join';
      const response = await client.fetch(
        `${TRICOUNT_BASE}/v1/user/${session.userId}/registry-synchronization`,
        {
          method: 'POST',
          headers: upstreamHeaders(credentials, session.token),
          body: JSON.stringify({
            all_registry_active: [{ public_identifier_token: token }],
            all_registry_archived: [],
            all_registry_deleted: [],
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (response.status === 429) throw new RateStop(stepName);
      joinStatus = response.status;
      stepName = '3 category write after join';
      categoryWrite = await attempt();
      joinRequired = categoryWrite.status >= 200 && categoryWrite.status < 300;
    }
    result.categoryWrite = categoryWrite;
    result.joinRequired = joinRequired;
    result.joinStatus = joinStatus;
    result.categoryOnlyVerified =
      categoryWrite.status >= 200 &&
      categoryWrite.status < 300 &&
      categoryWrite.categoryApplied &&
      categoryWrite.changedKeys.every((key) => /updated|modified/i.test(key));
    opts.log(
      `step 2-3: status=${categoryWrite.status} applied=${categoryWrite.categoryApplied} changedKeys=${categoryWrite.changedKeys.length} joinRequired=${joinRequired} joinStatus=${joinStatus ?? 'none'}`,
    );

    // Step 4: uuids in the path.
    stepName = '4 uuid in path';
    const body = { category: 'GROCERIES', category_custom: '' };
    const entryUuid = await rawPut(
      `${registryBase}/${index.registryId}/registry-entry/${a.uuid}`,
      session.token,
      body,
    );
    const registryUuid = str(registryObj.uuid);
    const byRegistryUuid =
      registryUuid === ''
        ? null
        : await rawPut(
            `${registryBase}/${registryUuid}/registry-entry/${a.id}`,
            session.token,
            body,
          );
    result.uuidInPath = {
      entryUuid: entryUuid.status,
      registryUuid: byRegistryUuid === null ? null : byRegistryUuid.status,
    };
    opts.log(
      `step 4: entryUuid=${entryUuid.status} registryUuid=${byRegistryUuid === null ? 'none' : byRegistryUuid.status}`,
    );

    // Step 5: custom text and how to clear it.
    stepName = '5 custom text';
    await write(b.id, 'OTHER', 'Regalos');
    result.customStored = str((await read()).get(b.uuid)?.category_custom) === 'Regalos';
    await write(a.id, 'OTHER', 'Regalos');
    await write(a.id, 'GROCERIES', '');
    const clearedBy = async (): Promise<boolean> =>
      str((await read()).get(a.uuid)?.category_custom) === '';
    result.customClearedByEmptyString = await clearedBy();
    if (!result.customClearedByEmptyString) {
      result.customClearedBy = 'none';
      const url = registryEntryUrl(session.userId, index.registryId, a.id);
      const variants: ['omitted' | 'null', Obj][] = [
        ['omitted', { category: 'GROCERIES' }],
        ['null', { category: 'GROCERIES', category_custom: null }],
      ];
      for (const [name, variant] of variants) {
        await write(a.id, 'OTHER', 'Regalos');
        await rawPut(url, session.token, variant);
        if (await clearedBy()) {
          result.customClearedBy = name;
          break;
        }
      }
    }
    opts.log(
      `step 5: customStored=${result.customStored} clearedByEmptyString=${result.customClearedByEmptyString}`,
    );

    // Step 6: UNCATEGORIZED.
    stepName = '6 uncategorized';
    await write(a.id, 'UNCATEGORIZED', '');
    const stored = (await read()).get(a.uuid) ?? {};
    result.uncategorized = {
      category: enumOnly(stored.category),
      customEmpty: str(stored.category_custom) === '',
    };
    opts.log(
      `step 6: category=${result.uncategorized.category} customEmpty=${result.uncategorized.customEmpty}`,
    );

    // Step 7: custom text lengths and characters (RESEARCH A7).
    stepName = '7 text edge cases';
    const cases: [keyof ShapeResult & string, string][] = [
      ['custom40', 'x'.repeat(40)],
      ['custom80', 'x'.repeat(80)],
      ['customEmoji', 'Mascotas 🐶'],
      ['customAccents', 'Café ñandú'],
      // 40 code points, 41 UTF-16 units, 81 UTF-8 bytes: the worst case for a byte or unit limit.
      ['custom40Multibyte', `${'ñ'.repeat(38)} 🐶`],
    ];
    const outcomes: Record<string, Write> = {};
    let firstRejectedLength: number | null = null;
    for (const [name, text] of cases) {
      const status = await write(a.id, 'OTHER', text);
      const ok = status >= 200 && status < 300;
      const storedEqualsSent = ok && str((await read()).get(a.uuid)?.category_custom) === text;
      outcomes[name] = { status, storedEqualsSent };
      if (!ok && firstRejectedLength === null) firstRejectedLength = codePoints(text);
    }
    Object.assign(result, outcomes);
    result.firstRejectedLength = firstRejectedLength;
    opts.log(
      `step 7: ${Object.entries(outcomes)
        .map(([name, outcome]) => `${name}=${outcome.status}/${outcome.storedEqualsSent}`)
        .join(' ')}`,
    );

    // Step 7b: SETTLED entry (RESEARCH A8). Restored to its recorded pair afterwards.
    stepName = '7b settled';
    if (picked.settled === null) {
      result.settledWrite = 'unmeasured';
    } else {
      const s = picked.settled;
      const original = (await read()).get(s.uuid) ?? {};
      const originalCategory = enumOnly(original.category);
      const restoreCategory = originalCategory === OTHER_SHAPE ? 'UNCATEGORIZED' : originalCategory;
      const restoreCustom = str(original.category_custom);
      const status = await write(s.id, 'GROCERIES', '');
      const after = (await read()).get(s.uuid) ?? {};
      result.settledWrite = {
        status,
        applied: after.category === 'GROCERIES' && str(after.category_custom) === '',
      };
      if (status >= 200 && status < 300) await write(s.id, restoreCategory, restoreCustom);
    }
    opts.log(
      `step 7b: settledWrite=${
        result.settledWrite === 'unmeasured'
          ? 'unmeasured'
          : `${result.settledWrite.status}/${result.settledWrite.applied}`
      }`,
    );

    // Step 8: error shapes, then C gets its final category for the app check.
    stepName = '8 errors';
    const unknownEntry = await rawPut(
      `${registryBase}/${index.registryId}/registry-entry/999999999`,
      session.token,
      body,
    );
    const invalidCategory = await rawPut(
      registryEntryUrl(session.userId, index.registryId, a.id),
      session.token,
      { category: 'NOT_A_CATEGORY', category_custom: '' },
    );
    const badSession = await rawPut(
      registryEntryUrl(session.userId, index.registryId, a.id),
      'not-a-session',
      body,
    );
    result.errors = { unknownEntry, invalidCategory, badSession };
    session = await login(credentials, client.fetch);
    await write(c.id, 'GROCERIES', '');
    opts.log(
      `step 8: unknownEntry=${unknownEntry.status} invalidCategory=${invalidCategory.status} badSession=${badSession.status}`,
    );
    result.completed = true;
  } catch (error) {
    if (!(error instanceof RateStop)) throw error;
    result.rateLimited = { step: error.step, elapsedMs: opts.now() - startedAt };
    opts.log(
      `stopped at the first 429: step ${error.step} after ${result.rateLimited.elapsedMs} ms`,
    );
  }
  return result;
}

const GROUPS: { gapMs: number; count: number; readEvery: number }[] = [
  { gapMs: 5000, count: 20, readEvery: 0 },
  { gapMs: 2000, count: 40, readEvery: 0 },
  { gapMs: 1000, count: 20, readEvery: 5 },
  { gapMs: 500, count: 20, readEvery: 0 },
];
const GROUP_PAUSE_MS = 120_000;
const PROBE_OFFSETS_MS = [60_000, 300_000, 600_000, 900_000, 1_800_000];
const SLOW_GAP_MS = 30_000;
const SLOW_COUNT = 10;
const BULK_LOCKOUT_LIMIT_MS = 900_000;

async function runRate(
  opts: SpikeOptions,
  ctx: {
    token: string;
    credentials: NonNullable<ReturnType<typeof readCredentials>>;
    client: Client;
    session: Session;
    registry: unknown;
    index: EntryIndex;
    categoryOnlyVerified: boolean;
  },
): Promise<RateResult> {
  const { token, credentials, client, session, index } = ctx;
  const a = pickEntries(ctx.registry, index).writable[0];
  if (a === undefined) {
    throw new Error('Need one NORMAL, ACTIVE uncategorized entry in the throwaway tricount');
  }
  const startedAt = opts.now();
  let calls = 0;
  let current = 'UNCATEGORIZED';
  let nextCategory = 'GROCERIES';

  // One toggle PUT, or one registry read. True when answered; false on a 429.
  const call = async (read: boolean): Promise<boolean> => {
    calls += 1;
    try {
      if (read) {
        await fetchRegistry(token, session, credentials, client.fetch);
      } else {
        await putRegistryEntry(
          session,
          credentials,
          client.fetch,
          { registryId: index.registryId, entryId: a.id },
          { category: nextCategory, categoryCustom: '' },
        );
        current = nextCategory;
        nextCategory = nextCategory === 'GROCERIES' ? 'TRANSPORT' : 'GROCERIES';
      }
      return true;
    } catch (error) {
      if (error instanceof UpstreamError) {
        if (error.status === 429) return false;
        throw new Error(`The rate step stopped on HTTP ${error.status}`);
      }
      throw error;
    }
  };

  const groups: RateGroup[] = [];
  let rateLimit: RateResult['rateLimit'] = null;

  for (const [position, spec] of GROUPS.entries()) {
    if (position > 0) await opts.sleep(GROUP_PAUSE_MS);
    const group: RateGroup = { gapMs: spec.gapMs, planned: spec.count, ok: 0, rateLimited: false };
    groups.push(group);
    for (let i = 1; i <= spec.count; i++) {
      if (i > 1) await opts.sleep(spec.gapMs);
      const onRead = spec.readEvery > 0 && i % spec.readEvery === 0;
      if (await call(onRead)) {
        group.ok += 1;
        continue;
      }
      group.rateLimited = true;
      const retryAfter = client.lastRetryAfter();
      rateLimit = {
        gapMs: spec.gapMs,
        indexInGroup: i,
        callsSinceStart: calls,
        elapsedMs: opts.now() - startedAt,
        onRead,
        retryAfterPresent: retryAfter !== null,
        retryAfterSeconds:
          retryAfter !== null && /^\d+$/.test(retryAfter) ? Number(retryAfter) : null,
      };
      break;
    }
    opts.log(
      `group gap=${spec.gapMs}ms: ok=${group.ok}/${group.planned} rateLimited=${group.rateLimited}`,
    );
    if (rateLimit !== null) break;
  }

  // Lockout: one PUT at +1, +5, +10, +15 and +30 minutes after the 429, until one succeeds.
  const probes: RateResult['probes'] = [];
  let lockoutMs: number | null = null;
  if (rateLimit !== null) {
    let waited = 0;
    for (const offsetMs of PROBE_OFFSETS_MS) {
      await opts.sleep(offsetMs - waited);
      waited = offsetMs;
      const ok = await call(false);
      probes.push({ offsetMs, ok });
      if (ok) {
        lockoutMs = offsetMs;
        break;
      }
    }
    opts.log(`lockout: probes=${probes.length} lockoutMs=${lockoutMs ?? 'none within 30 min'}`);
  }

  const passed = (group: RateGroup) => group.ok === group.planned;
  const bulkHolds =
    ctx.categoryOnlyVerified &&
    groups.some((group) => group.gapMs === 2000 && passed(group)) &&
    (rateLimit === null || (lockoutMs !== null && lockoutMs <= BULK_LOCKOUT_LIMIT_MS));

  // Single writes 30 s apart: run whenever a 429 was survived and the bulk design does not hold.
  let slowGroup: RateResult['slowGroup'] = null;
  if (rateLimit !== null && lockoutMs !== null && !bulkHolds) {
    const slow = { gapMs: SLOW_GAP_MS, planned: SLOW_COUNT, ok: 0, rateLimited: false };
    let rateLimitedCount = 0;
    for (let i = 1; i <= SLOW_COUNT; i++) {
      await opts.sleep(SLOW_GAP_MS);
      if (await call(false)) slow.ok += 1;
      else rateLimitedCount += 1;
    }
    slow.rateLimited = rateLimitedCount > 0;
    slowGroup = { ...slow, rateLimitedCount };
    opts.log(
      `slow group gap=${SLOW_GAP_MS}ms: ok=${slow.ok}/${SLOW_COUNT} rateLimited=${rateLimitedCount}`,
    );
  }

  // Leave A on GROCERIES when the budget allows.
  let leftMidToggle = false;
  if (current !== 'GROCERIES') {
    nextCategory = 'GROCERIES';
    if (!(await call(false))) {
      leftMidToggle = true;
      opts.log('entry A was left mid-toggle: the last write was rate limited');
    }
  }

  const passedGaps = [...groups, ...(slowGroup === null ? [] : [slowGroup])]
    .filter(passed)
    .map((group) => group.gapMs);
  const smallest = passedGaps.length === 0 ? null : Math.min(...passedGaps);
  const recommended = {
    WRITE_GAP_MS:
      smallest === null ? null : Math.max(1500, Math.ceil((smallest * 1.5) / 500) * 500),
    // A lockout longer than the longest probe is recorded as that probe: a lower bound.
    WRITE_LOCKOUT_MS:
      rateLimit === null ? BULK_LOCKOUT_LIMIT_MS : (lockoutMs ?? PROBE_OFFSETS_MS.at(-1) ?? 0),
  };
  const verdict: RateResult['verdict'] = bulkHolds
    ? 'GO-BULK'
    : slowGroup !== null && passed(slowGroup)
      ? 'GO-SINGLE'
      : 'NO-GO';
  opts.log(
    `verdict=${verdict} WRITE_GAP_MS=${recommended.WRITE_GAP_MS ?? 'none'} WRITE_LOCKOUT_MS=${recommended.WRITE_LOCKOUT_MS}`,
  );

  return {
    groups,
    rateLimit,
    probes,
    lockoutMs,
    slowGroup,
    categoryOnlyVerified: ctx.categoryOnlyVerified,
    recommended,
    verdict,
    leftMidToggle,
  };
}

export async function runSpike(opts: SpikeOptions): Promise<SpikeSummary> {
  const { token, credentials } = readTarget(opts);
  const client = makeClient(opts.fetch, opts.sleep, opts.step === 'shape' ? SHAPE_PAUSE_MS : 0);

  const session = await login(credentials, client.fetch);
  const registry = await fetchRegistry(token, session, credentials, client.fetch);
  if (registry === null)
    throw new Error('The spike token matches no tricount for this installation');
  const title = isObj(registry) ? registry.title : undefined;
  if (typeof title !== 'string' || !title.includes(MARKER)) {
    throw new Error(`Refused: the tricount name lacks the ${MARKER} marker; nothing was written`);
  }
  const index = indexRegistry(registry);
  if (index === null) throw new Error('The registry has no integer id');

  const summaryPath = join(opts.outDir, 'spike-summary.json');
  const summary = readSummary(summaryPath);
  const ctx = { token, credentials, client, session, registry, index };
  if (opts.step === 'shape') {
    summary.shape = await runShape(opts, ctx);
  } else {
    const categoryOnlyVerified = summary.shape?.categoryOnlyVerified === true;
    if (!categoryOnlyVerified) {
      opts.log('no verified category-only write in the summary: run --step shape first');
    }
    summary.rate = await runRate(opts, { ...ctx, categoryOnlyVerified });
  }

  mkdirSync(opts.outDir, { recursive: true, mode: 0o700 });
  writePrivate(summaryPath, summary);
  opts.log(`wrote ${summaryPath}`);
  return summary;
}

function flag(argv: string[], name: string, fallback: string): string {
  const index = argv.indexOf(name);
  return (index >= 0 ? argv[index + 1] : undefined) ?? fallback;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const step = flag(argv, '--step', '');
  if (step !== 'shape' && step !== 'rate') {
    console.error('Pass --step shape or --step rate');
    process.exit(1);
  }
  runSpike({
    step,
    // D-19: the dev installation and a throwaway tricount only, never the production files.
    credsPath: resolve(flag(argv, '--creds', '.private/tricount-creds.dev.env')),
    spikePath: resolve(flag(argv, '--spike', '.private/spike.env')),
    prodPath: resolve(flag(argv, '--prod', '.private/tricount-creds.env')),
    outDir: resolve(flag(argv, '--out', '.private')),
    fetch: globalThis.fetch,
    log: (line) => console.log(line),
    now: nowMs,
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  }).then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : 'spike failed');
      process.exit(1);
    },
  );
}
