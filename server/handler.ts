import {
  categoryWriteSchema,
  MAX_WRITE_BODY_BYTES,
  patchSnapshotEntry,
  WRITE_LOCKOUT_MS,
} from '../shared/categoryWrite.ts';
import { nowMs, toIsoInstant } from '../shared/clock.ts';
import type { ErrorCode, Snapshot } from '../shared/snapshot.ts';
import { isValidToken } from '../shared/token.ts';
import { type Credentials, type Env, readAllowedTokens, readCredentials } from './config.ts';
import { type EntryIndex, indexRegistry, projectRegistry } from './project.ts';
import { createSessionManager } from './session.ts';
import { fetchRegistry, putRegistryEntry, UpstreamError } from './upstream.ts';

// This deps shape is a contract for plans 01-04 and 01-06.
export type ProxyDeps = {
  env: Env;
  fetch: typeof fetch;
  now?: () => number;
};

// D-21: the per-token server cache is kept (with in-flight de-duplication) so the UI's own 30 s
// guard cannot be bypassed into a Tricount 429.
export const SNAPSHOT_TTL_MS = 30_000;

// How long the server-side entry index (uuid -> integer id) is trusted before a write reloads it.
export const INDEX_TTL_MS = 600_000;

// A classified failure: the body carries only the code, the log line the code and upstream status.
class ProxyFailure extends Error {
  httpStatus: number;
  code: ErrorCode;
  upstreamStatus: number | undefined;

  constructor(httpStatus: number, code: ErrorCode, upstreamStatus?: number) {
    super(code);
    this.httpStatus = httpStatus;
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}

// Status table (RESEARCH.md error contract). 429 is never retried; a login 400 is an auth failure,
// a registry 400 is not. Anything else, including network errors and timeouts, is unavailable.
function classify(phase: 'login' | 'registry' | 'write', error: unknown): ProxyFailure {
  if (error instanceof ProxyFailure) return error;
  const upstreamStatus = error instanceof UpstreamError ? error.status : undefined;
  if (upstreamStatus === 422) return new ProxyFailure(502, 'UPSTREAM_CLIENT_OUTDATED', 422);
  if (upstreamStatus === 429) return new ProxyFailure(503, 'UPSTREAM_RATE_LIMITED', 429);
  if (
    upstreamStatus === 401 ||
    upstreamStatus === 403 ||
    (phase === 'login' && upstreamStatus === 400)
  ) {
    return new ProxyFailure(502, 'UPSTREAM_AUTH', upstreamStatus);
  }
  // A PUT answered 404: the entry is gone upstream (or the installation has not joined the tricount).
  if (phase === 'write' && upstreamStatus === 404) {
    return new ProxyFailure(502, 'WRITE_REFUSED', 404);
  }
  return new ProxyFailure(503, 'UPSTREAM_UNAVAILABLE', upstreamStatus);
}

async function step<T>(phase: 'login' | 'registry' | 'write', run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw classify(phase, error);
  }
}

// No CORS headers on purpose: same origin only, so other sites cannot use the proxy from a browser.
const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...extra } });
}

// Error bodies carry only the code: no upstream body, message, URL or token. The log line carries
// the code and the upstream status and nothing else.
function fail(
  status: number,
  code: ErrorCode,
  upstreamStatus?: number,
  extra?: Record<string, string>,
): Response {
  console.error(JSON.stringify({ code, upstreamStatus }));
  return json(status, { error: { code } }, extra);
}

export function createProxy(deps: ProxyDeps) {
  const now = deps.now ?? nowMs;
  let sessions: ReturnType<typeof createSessionManager> | undefined;
  const cache = new Map<string, { atMs: number; promise: Promise<Snapshot> }>();
  // Entry uuid -> integer id, rebuilt from the raw registry on every read. It never leaves memory.
  const indexes = new Map<string, { atMs: number; index: EntryIndex }>();
  // Forced index reloads: one in flight per token, shared by every write that needs it, and the
  // attempt time is recorded before the upstream call so a failed reload still spaces the next one.
  const reloads = new Map<string, { atMs: number; pending: Promise<unknown> | null }>();

  function reloadIndex(token: string, creds: Credentials): Promise<unknown> {
    const current = reloads.get(token);
    if (current?.pending) return current.pending;
    const attempt: { atMs: number; pending: Promise<unknown> | null } = {
      atMs: now(),
      pending: null,
    };
    reloads.set(token, attempt);
    attempt.pending = snapshotFor(token, creds, true).finally(() => {
      attempt.pending = null;
    });
    return attempt.pending;
  }
  // After any 429 every write fails fast until this instant (D-17). Per instance, never retried.
  let lockedUntilMs = 0;

  function failWith(failure: ProxyFailure): Response {
    if (failure.code === 'UPSTREAM_RATE_LIMITED') lockedUntilMs = now() + WRITE_LOCKOUT_MS;
    return fail(failure.httpStatus, failure.code, failure.upstreamStatus);
  }

  async function load(token: string, creds: Credentials): Promise<Snapshot> {
    sessions ??= createSessionManager(creds, deps.fetch, now);
    const manager = sessions;

    let session = await step('login', () => manager.get());
    let registry: unknown;
    try {
      registry = await step('registry', () => fetchRegistry(token, session, creds, deps.fetch));
    } catch (error) {
      // 401/403 on the read: log in again exactly once and retry exactly once, never loop.
      if (!(error instanceof ProxyFailure) || error.code !== 'UPSTREAM_AUTH') throw error;
      session = await step('login', () => manager.refresh());
      registry = await step('registry', () => fetchRegistry(token, session, creds, deps.fetch));
    }
    if (registry === null) throw new ProxyFailure(404, 'TRICOUNT_NOT_FOUND');
    const index = indexRegistry(registry);
    if (index !== null) indexes.set(token, { atMs: now(), index });
    return projectRegistry(registry, toIsoInstant(now()));
  }

  function snapshotFor(token: string, creds: Credentials, force = false): Promise<Snapshot> {
    const hit = cache.get(token);
    if (!force && hit !== undefined && now() - hit.atMs < SNAPSHOT_TTL_MS) return hit.promise;

    const entry = { atMs: now(), promise: load(token, creds) };
    cache.set(token, entry);
    // A failure is never cached: the next request reaches upstream again.
    entry.promise.catch(() => {
      if (cache.get(token) === entry) cache.delete(token);
    });
    return entry.promise;
  }

  async function handleRead(request: Request): Promise<Response> {
    const params = new URL(request.url).searchParams;
    const keys = [...params.keys()];
    const values = params.getAll('token');
    if (keys.length !== 1 || keys[0] !== 'token' || values.length !== 1) {
      return fail(400, 'INVALID_TOKEN');
    }
    const token = values[0] ?? '';
    if (!isValidToken(token)) return fail(400, 'INVALID_TOKEN');

    // Fail closed: no upstream call happens before the allowlist check passes.
    const allowed = readAllowedTokens(deps.env);
    if (allowed.size === 0) return fail(500, 'PROXY_NOT_CONFIGURED');
    if (!allowed.has(token)) return fail(403, 'TOKEN_NOT_ALLOWED');

    const creds = readCredentials(deps.env);
    if (creds === null) return fail(500, 'PROXY_NOT_CONFIGURED');

    try {
      return json(200, await snapshotFor(token, creds));
    } catch (error) {
      const failure =
        error instanceof ProxyFailure ? error : new ProxyFailure(503, 'UPSTREAM_UNAVAILABLE');
      return failWith(failure);
    }
  }

  // Gate order (D-15): every refusal below happens before any upstream call.
  async function handleWrite(request: Request): Promise<Response> {
    // The token travels in the body, so a query string is never valid on a write.
    if ([...new URL(request.url).searchParams.keys()].length > 0) {
      return fail(400, 'INVALID_REQUEST');
    }

    // A cross-site browser must preflight a non-simple content type, and no CORS allow header is ever
    // sent, so the preflight fails; Sec-Fetch-Site then closes the same-site gap.
    const mediaType = (request.headers.get('content-type') ?? '')
      .split(';')[0]
      ?.trim()
      .toLowerCase();
    if (mediaType !== 'application/json') return fail(415, 'UNSUPPORTED_MEDIA_TYPE');
    const site = request.headers.get('sec-fetch-site');
    if (site !== null && site !== 'same-origin' && site !== 'none') {
      return fail(403, 'CROSS_SITE_REQUEST');
    }

    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_WRITE_BODY_BYTES) {
      return fail(413, 'INVALID_REQUEST');
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return fail(400, 'INVALID_REQUEST');
    }
    const parsed = categoryWriteSchema.safeParse(body);
    if (!parsed.success) return fail(400, 'INVALID_REQUEST');
    const { token, entryId, category, categoryCustom } = parsed.data;

    // Fail closed, as for reads: no upstream call happens before the allowlist check passes.
    const allowed = readAllowedTokens(deps.env);
    if (allowed.size === 0) return fail(500, 'PROXY_NOT_CONFIGURED');
    if (!allowed.has(token)) return fail(403, 'TOKEN_NOT_ALLOWED');

    const creds = readCredentials(deps.env);
    if (creds === null) return fail(500, 'PROXY_NOT_CONFIGURED');

    if (now() < lockedUntilMs) {
      return fail(503, 'UPSTREAM_RATE_LIMITED', undefined, {
        'Retry-After': String(Math.ceil((lockedUntilMs - now()) / 1000)),
      });
    }

    try {
      // The index is reloaded when it is missing or older than INDEX_TTL_MS, and an unknown uuid
      // reloads it at most once per SNAPSHOT_TTL_MS, so repeated bad uuids cannot hammer Tricount.
      let known = indexes.get(token);
      let entry = known?.index.entries.get(entryId);
      const lastReloadMs = Math.max(
        known?.atMs ?? Number.NEGATIVE_INFINITY,
        reloads.get(token)?.atMs ?? Number.NEGATIVE_INFINITY,
      );
      if (
        reloads.get(token)?.pending ||
        known === undefined ||
        now() - known.atMs >= INDEX_TTL_MS ||
        (entry === undefined && now() - lastReloadMs >= SNAPSHOT_TTL_MS)
      ) {
        await reloadIndex(token, creds);
        known = indexes.get(token);
        entry = known?.index.entries.get(entryId);
      }
      if (known === undefined || entry === undefined) {
        throw new ProxyFailure(404, 'ENTRY_NOT_FOUND');
      }
      // Unknown-status NORMAL entries and SETTLED ones are written: 02.1-SPIKE.md reads
      // `SETTLED write: unmeasured`, so an upstream refusal surfaces through classify (RESEARCH A8).
      if (entry.type !== 'NORMAL' || entry.status === 'INACTIVE') {
        throw new ProxyFailure(409, 'ENTRY_NOT_WRITABLE');
      }

      sessions ??= createSessionManager(creds, deps.fetch, now);
      const manager = sessions;
      const ids = { registryId: known.index.registryId, entryId: entry.id };
      const put = (session: Awaited<ReturnType<typeof manager.get>>) =>
        step('write', () =>
          putRegistryEntry(session, creds, deps.fetch, ids, { category, categoryCustom }),
        );

      const session = await step('login', () => manager.get());
      try {
        await put(session);
      } catch (error) {
        // 401/403 on the write: log in again exactly once and retry exactly once, never loop.
        if (!(error instanceof ProxyFailure) || error.code !== 'UPSTREAM_AUTH') throw error;
        const retrySession = await step('login', () => manager.refresh());
        try {
          await put(retrySession);
        } catch (retryError) {
          // Still refused after a fresh login: the credentials work (reads do), so this is the write
          // itself being refused, and "register a new installation" would be the wrong remedy.
          if (retryError instanceof ProxyFailure && retryError.code === 'UPSTREAM_AUTH') {
            throw new ProxyFailure(502, 'WRITE_REFUSED', retryError.upstreamStatus);
          }
          throw retryError;
        }
      }

      // Write-through: the cached snapshot shows the new category without another registry read.
      const cached = cache.get(token);
      if (cached !== undefined) {
        cached.promise = cached.promise.then((snapshot) =>
          patchSnapshotEntry(snapshot, entryId, { category, categoryCustom }),
        );
        // A read still in flight may reject later; its readers handle that, this chain must not leak it.
        cached.promise.catch(() => {});
      }
      return json(200, { ok: true });
    } catch (error) {
      return failWith(classify('write', error));
    }
  }

  async function handle(request: Request): Promise<Response> {
    if (request.method === 'GET') return handleRead(request);
    if (request.method === 'POST') return handleWrite(request);
    return fail(405, 'METHOD_NOT_ALLOWED', undefined, { Allow: 'GET, POST' });
  }

  return { handle };
}
