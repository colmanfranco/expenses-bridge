// The version string is quoted from the upstream client. Tricount answers 422 when it is too old,
// so it is overridable through TRICOUNT_USER_AGENT without a code change (DATA-07).
export const DEFAULT_USER_AGENT =
  'com.bunq.tricount.android:RELEASE:14.10.1:500004160:ANDROID:13:C';

export type Env = Readonly<Record<string, string | undefined>>;

export type Credentials = { appId: string; deviceToken: string; userAgent: string };

// Exact, case-sensitive matching after trimming each comma-separated entry.
export function readAllowedTokens(env: Env): Set<string> {
  const raw = env.TRICOUNT_ALLOWED_TOKENS ?? '';
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry !== ''),
  );
}

export function readCredentials(env: Env): Credentials | null {
  const appId = env.TRICOUNT_APP_ID?.trim();
  const deviceToken = env.TRICOUNT_DEVICE_TOKEN?.trim();
  if (!appId || !deviceToken) return null;
  const userAgent = env.TRICOUNT_USER_AGENT?.trim() || DEFAULT_USER_AGENT;
  return { appId, deviceToken, userAgent };
}
