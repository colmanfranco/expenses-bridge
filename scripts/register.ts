import { generateKeyPairSync, randomUUID } from 'node:crypto';
import {
  closeSync,
  fchmodSync,
  ftruncateSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// One-time registration of this app's own Tricount installation (D-13). Self-contained on purpose:
// node built-ins only, no relative imports, so it keeps working whatever else changes in the repo.
// Registration is one-way (an installation UUID registers once), so the output file is created
// exclusively, with mode 600, before the request is sent, and nothing secret is ever printed.

// Same literal as server/config.ts; tests/scripts/pipeline.test.ts asserts they stay equal.
export const DEFAULT_USER_AGENT =
  'com.bunq.tricount.android:RELEASE:14.10.1:500004160:ANDROID:13:C';

const REGISTER_URL = 'https://api.tricount.bunq.com/v1/session-registry-installation';

type RegisterOptions = {
  outPath: string;
  userAgent: string;
  fetch: typeof fetch;
  log: (line: string) => void;
};

function writeWhole(fd: number, text: string): void {
  ftruncateSync(fd, 0);
  writeSync(fd, text, 0);
}

function isPendingOnly(text: string): boolean {
  return text.startsWith('# PENDING') && !text.includes('TRICOUNT_DEVICE_TOKEN=');
}

// A failed run removes its own file when it still holds only the PENDING marker, so nothing
// misleading is left behind. Returns false when the file could not be checked or removed.
function removeIfPendingOnly(outPath: string): boolean {
  try {
    if (!isPendingOnly(readFileSync(outPath, 'utf8'))) return false;
    rmSync(outPath);
    return true;
  } catch {
    return false;
  }
}

export async function register(opts: RegisterOptions): Promise<void> {
  const { outPath, userAgent, log } = opts;
  const fetchFn = opts.fetch;

  mkdirSync(dirname(outPath), { recursive: true, mode: 0o700 });

  let fd: number;
  try {
    fd = openSync(outPath, 'wx', 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    log(`Refusing to register: ${outPath} already exists.`);
    // A file that still holds only the PENDING marker has no credentials to keep: an earlier run was
    // killed before it got a device token (a failure that ends normally removes the file itself).
    let existing = '';
    try {
      existing = readFileSync(outPath, 'utf8');
    } catch {
      // Unreadable: fall through to the keep-it advice.
    }
    if (isPendingOnly(existing)) {
      log(
        'That file is an incomplete registration (it holds no credentials), so it can be deleted.',
      );
      log(`Next step: delete ${outPath} and run the registration again.`);
    } else {
      log(
        'Registration is one-way: keep that file. Delete it only to register a NEW installation.',
      );
    }
    throw new Error('credentials file already exists');
  }

  // The failures below that already log their reason set this, so the catch does not repeat it.
  let advised = false;
  let failed = false;
  try {
    fchmodSync(fd, 0o600);
    // Created before the network call: a write failure can then never follow the one-way POST.
    writeWhole(fd, `# PENDING registration started ${Temporal.Now.instant().toString()}\n`);

    // Only the public key is sent; the private key is never written, logged or kept.
    const { publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    });
    const appId = randomUUID();

    const response = await fetchFn(REGISTER_URL, {
      method: 'POST',
      headers: {
        'User-Agent': userAgent,
        'app-id': appId,
        'X-Bunq-Client-Request-Id': randomUUID(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        app_installation_uuid: appId,
        client_public_key: publicKey,
        device_description: 'Android',
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const body = (await response.json()) as { Error?: { error_description?: unknown }[] };
        const description = body.Error?.[0]?.error_description;
        if (typeof description === 'string') detail = ` (${description})`;
      } catch {
        // The failure body is optional; the status is enough.
      }
      log(`Registration failed: HTTP ${response.status}${detail}`);
      advised = true;
      throw new Error(`registration failed with HTTP ${response.status}`);
    }

    const merged: Record<string, unknown> = {};
    const items = ((await response.json()) as { Response?: unknown }).Response;
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item && typeof item === 'object' && !Array.isArray(item)) Object.assign(merged, item);
      }
    }
    const deviceToken = (merged.TokenDevice as { token?: unknown } | undefined)?.token;
    if (typeof deviceToken !== 'string' || deviceToken === '') {
      log(`Registration answered without a device token. Top-level keys: ${Object.keys(merged)}`);
      advised = true;
      throw new Error('registration response has no device token');
    }

    writeWhole(
      fd,
      [
        `# Tricount installation registered ${Temporal.Now.instant().toString()}`,
        '# Keep this file and a copy of TRICOUNT_DEVICE_TOKEN in a password manager. Never commit or paste it.',
        `TRICOUNT_APP_ID=${appId}`,
        `TRICOUNT_DEVICE_TOKEN=${deviceToken}`,
        '',
      ].join('\n'),
    );
  } catch (error) {
    failed = true;
    if (!advised) {
      log(
        `Registration did not complete: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
    throw error;
  } finally {
    closeSync(fd);
    if (failed) {
      if (removeIfPendingOnly(outPath)) {
        log(`Removed the incomplete ${outPath}. Next step: run the registration again.`);
      } else {
        log(`Next step: delete ${outPath} and run the registration again.`);
      }
    }
  }

  log(`Credentials written to ${outPath} (mode 600).`);
  log('Variables written: TRICOUNT_APP_ID, TRICOUNT_DEVICE_TOKEN');
  log('Next steps:');
  log('  1. Vercel: Settings > Environment Variables > Import .env with that file, type Secret,');
  log('     or `vercel env add TRICOUNT_APP_ID production --type secret` (and the device token).');
  log('  2. Redeploy, because an edited variable only applies to a new deployment.');
}

function parseArgs(argv: string[]): { out: string } {
  const index = argv.indexOf('--out');
  const value = index >= 0 ? argv[index + 1] : undefined;
  return { out: value ?? '.private/tricount-creds.env' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { out } = parseArgs(process.argv.slice(2));
  register({
    outPath: resolve(out),
    userAgent: process.env.TRICOUNT_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
    fetch: globalThis.fetch,
    log: (line) => console.log(line),
  }).then(
    () => process.exit(0),
    (error: unknown) => {
      // The refusal and failure reasons were already logged; print only a generic reason here.
      console.error(error instanceof Error ? error.message : 'registration failed');
      process.exit(1);
    },
  );
}
