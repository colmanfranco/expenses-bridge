import type { ErrorCode } from '../shared/snapshot.ts';
import { isValidToken } from '../shared/token.ts';
import { type Env, readAllowedTokens, readCredentials } from './config.ts';
import { projectRegistry } from './project.ts';
import { fetchRegistry, login, UpstreamError } from './upstream.ts';

// This deps shape is a contract for plans 01-04 and 01-06.
export type ProxyDeps = {
  env: Env;
  fetch: typeof fetch;
  now?: () => number;
};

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
  const now = deps.now ?? Date.now;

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
      const session = await login(creds, deps.fetch);
      const registry = await fetchRegistry(token, session, creds, deps.fetch);
      if (registry === null) return fail(404, 'TRICOUNT_NOT_FOUND');
      return json(200, projectRegistry(registry, new Date(now()).toISOString()));
    } catch (error) {
      // Plan 01-04 adds session reuse and the full upstream status table.
      return fail(
        503,
        'UPSTREAM_UNAVAILABLE',
        error instanceof UpstreamError ? error.status : undefined,
      );
    }
  }

  return { handle };
}
