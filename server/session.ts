import type { Credentials } from './config.ts';
import { login } from './upstream.ts';

export type Session = { token: string; userId: number; expiresAtMs: number };

// A 7-day session is replaced once less than this is left (about 6 days in). Harmless if the
// margin is off: a 401/403 from the registry also triggers one re-login.
const REFRESH_MARGIN_MS = 24 * 60 * 60 * 1000;

// Module-memory session. The token lives only in this closure: it is never returned in a response
// and never logged. Re-login does not invalidate earlier session tokens (live-verified), so several
// function instances each holding their own session is safe; single-flight only saves calls.
export function createSessionManager(
  creds: Credentials,
  fetchFn: typeof fetch,
  now: () => number,
): { get(): Promise<Session>; refresh(): Promise<Session> } {
  let cached: Session | null = null;
  let inflight: Promise<Session> | null = null;

  function start(): Promise<Session> {
    inflight ??= (async () => {
      const upstream = await login(creds, fetchFn);
      const session: Session = {
        token: upstream.token,
        userId: upstream.userId,
        expiresAtMs: now() + upstream.timeoutSeconds * 1000,
      };
      cached = session;
      return session;
    })().finally(() => {
      // Cleared on success and on failure alike, so a failed login is never cached.
      inflight = null;
    });
    return inflight;
  }

  return {
    get() {
      if (cached !== null && cached.expiresAtMs - now() > REFRESH_MARGIN_MS) {
        return Promise.resolve(cached);
      }
      return start();
    },
    refresh() {
      cached = null;
      return start();
    },
  };
}
