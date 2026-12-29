import type { Credentials } from './config.ts';

// Host and paths are constants. These two calls (device-token login, registry read) are the only
// upstream calls in the codebase; the proxy never forwards arbitrary paths or methods.
export const TRICOUNT_BASE = 'https://api.tricount.bunq.com';

export class UpstreamError extends Error {
  status: number;

  constructor(status: number, message = `upstream status ${status}`) {
    super(message);
    this.status = status;
  }
}

export function upstreamHeaders(creds: Credentials, auth?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': creds.userAgent,
    'app-id': creds.appId,
    'X-Bunq-Client-Request-Id': crypto.randomUUID(),
    'Content-Type': 'application/json',
  };
  if (auth !== undefined) headers['X-Bunq-Client-Authentication'] = auth;
  return headers;
}

// The Response array holds single-key objects; merge them by key, never by position.
export function mergeEnvelope(json: unknown): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  const items = (json as { Response?: unknown } | null)?.Response;
  if (!Array.isArray(items)) return merged;
  for (const item of items) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      for (const [key, value] of Object.entries(item)) merged[key] = value;
    }
  }
  return merged;
}

export function registryUrl(userId: number | string, shareToken: string): string {
  const query = new URLSearchParams({ public_identifier_token: shareToken });
  return `${TRICOUNT_BASE}/v1/user/${userId}/registry?${query}`;
}

export type Session = { token: string; userId: number; timeoutSeconds: number };

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new UpstreamError(response.status, 'upstream body is not JSON');
  }
}

export async function login(creds: Credentials, fetchFn: typeof fetch): Promise<Session> {
  const response = await fetchFn(`${TRICOUNT_BASE}/v1/session-registry-installation`, {
    method: 'POST',
    headers: upstreamHeaders(creds, creds.deviceToken),
    // The public key is omitted: live-verified as accepted on re-login.
    body: JSON.stringify({ app_installation_uuid: creds.appId, device_description: 'Android' }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new UpstreamError(response.status);
  const merged = mergeEnvelope(await readJson(response));
  const token = (merged.Token as { token?: unknown } | undefined)?.token;
  const person = merged.UserPerson as { id?: unknown; session_timeout?: unknown } | undefined;
  if (typeof token !== 'string' || token === '' || person?.id === undefined) {
    throw new UpstreamError(response.status, 'login response has no session');
  }
  const userId = Number(person.id);
  if (!Number.isFinite(userId))
    throw new UpstreamError(response.status, 'login response has no user');
  const timeout = Number(person.session_timeout);
  return {
    token,
    userId,
    timeoutSeconds: Number.isFinite(timeout) && timeout > 0 ? timeout : 604800,
  };
}

// Returns the Registry value, or null when upstream answered with no Registry (unknown token).
export async function fetchRegistry(
  shareToken: string,
  session: Pick<Session, 'token' | 'userId'>,
  creds: Credentials,
  fetchFn: typeof fetch,
): Promise<unknown | null> {
  const response = await fetchFn(registryUrl(session.userId, shareToken), {
    method: 'GET',
    headers: upstreamHeaders(creds, session.token),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new UpstreamError(response.status);
  const json = await readJson(response);
  const items = (json as { Response?: unknown } | null)?.Response;
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    if (item && typeof item === 'object' && 'Registry' in item) {
      return (item as { Registry: unknown }).Registry ?? null;
    }
  }
  return null;
}
