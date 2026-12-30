import { nowMs, toIsoInstant } from '../shared/clock.ts';
import type { ErrorCode, Snapshot } from '../shared/snapshot.ts';
import { isValidToken } from '../shared/token.ts';
import { type Credentials, type Env, readAllowedTokens, readCredentials } from './config.ts';
import { projectRegistry } from './project.ts';
import { createSessionManager } from './session.ts';
import { fetchRegistry, UpstreamError } from './upstream.ts';

// This deps shape is a contract for plans 01-04 and 01-06.
export type ProxyDeps = {
  env: Env;
  fetch: typeof fetch;
  now?: () => number;
};

// D-21: the per-token server cache is kept (with in-flight de-duplication) so the UI's own 30 s
// guard cannot be bypassed into a Tricount 429.
export const SNAPSHOT_TTL_MS = 30_000;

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
function classify(phase: 'login' | 'registry', error: unknown): ProxyFailure {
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
  return new ProxyFailure(503, 'UPSTREAM_UNAVAILABLE', upstreamStatus);
}

async function step<T>(phase: 'login' | 'registry', run: () => Promise<T>): Promise<T> {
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
    return projectRegistry(registry, toIsoInstant(now()));
  }

  function snapshotFor(token: string, creds: Credentials): Promise<Snapshot> {
    const hit = cache.get(token);
    if (hit !== undefined && now() - hit.atMs < SNAPSHOT_TTL_MS) return hit.promise;

    const entry = { atMs: now(), promise: load(token, creds) };
    cache.set(token, entry);
    // A failure is never cached: the next request reaches upstream again.
    entry.promise.catch(() => {
      if (cache.get(token) === entry) cache.delete(token);
    });
    return entry.promise;
  }

  async function handle(request: Request): Promise<Response> {
    if (request.method !== 'GET')
      return fail(405, 'METHOD_NOT_ALLOWED', undefined, { Allow: 'GET' });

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
      return fail(failure.httpStatus, failure.code, failure.upstreamStatus);
    }
  }

  return { handle };
}
