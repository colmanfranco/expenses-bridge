import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { readAllowedTokens, readCredentials } from '../server/config.ts';
import { login, TRICOUNT_BASE, upstreamHeaders } from '../server/upstream.ts';

// User-run one-time production join (D-19, D-20, D-21): the production installation becomes a
// participant of the real tricount so the deployed app's category writes are accepted. The join
// request lives here and nowhere under server/, api/, shared/ or src/ (D-15). Nothing is sent
// without --confirm. Console output is HTTP statuses only: never the share token, the device
// token, the app id, the session token or the user id (Phase 1 D-14).

export async function joinTricount(opts: {
  credsPath: string;
  tokensPath: string;
  confirm: boolean;
  fetch: typeof fetch;
  log: (line: string) => void;
}): Promise<number> {
  const { credsPath, tokensPath, log } = opts;

  // parseEnv returns a plain object: process.env is never touched.
  const creds = readCredentials(parseEnv(readFileSync(credsPath, 'utf8')));
  if (creds === null) {
    throw new Error(`Missing TRICOUNT_APP_ID or TRICOUNT_DEVICE_TOKEN in ${credsPath}`);
  }

  const tokens = [...readAllowedTokens(parseEnv(readFileSync(tokensPath, 'utf8')))];
  const [token] = tokens;
  if (tokens.length !== 1 || token === undefined) {
    throw new Error(`TRICOUNT_ALLOWED_TOKENS in ${tokensPath} must hold exactly one share token`);
  }

  if (!opts.confirm) {
    log(
      'Dry run: nothing sent. Run again with --confirm to join the tricount with the production installation.',
    );
    return 0;
  }

  const session = await login(creds, opts.fetch);
  const response = await opts.fetch(
    `${TRICOUNT_BASE}/v1/user/${session.userId}/registry-synchronization`,
    {
      method: 'POST',
      headers: { ...upstreamHeaders(creds, session.token), 'Content-Type': 'application/json' },
      // The verified body (RESEARCH Pitfall 4): the token only, no member link, nothing deleted.
      body: JSON.stringify({
        all_registry_active: [{ public_identifier_token: token }],
        all_registry_archived: [],
        all_registry_deleted: [],
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok) throw new Error(`Join request failed: HTTP ${response.status}`);

  log(`join: HTTP ${response.status}`);
  return response.status;
}

function flag(argv: string[], name: string, fallback: string): string {
  const index = argv.indexOf(name);
  return (index >= 0 ? argv[index + 1] : undefined) ?? fallback;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  joinTricount({
    // The production installation joins; the share token comes from the dev file's allowlist.
    credsPath: resolve(flag(argv, '--creds', '.private/tricount-creds.env')),
    tokensPath: resolve(flag(argv, '--tokens', '.private/tricount-creds.dev.env')),
    confirm: argv.includes('--confirm'),
    fetch: globalThis.fetch,
    log: (line) => console.log(line),
  }).then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : 'join failed');
      process.exit(1);
    },
  );
}
