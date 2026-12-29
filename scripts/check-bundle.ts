import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { readAllowedTokens } from '../server/config.ts';

// Proves the built bundle holds no upstream markers and no credential value. Prints file paths and
// labels only, never a needle value.

type Needle = { label: string; value: string };

const CREDENTIAL_FILES = ['.private/tricount-creds.env', '.private/tricount-creds.dev.env'];
const GENERIC_MARKERS = [
  'api.tricount.bunq.com',
  'X-Bunq',
  'session-registry-installation',
  'TokenDevice',
];

export function collectFiles(paths: string[]): string[] {
  const files: string[] = [];
  const walk = (path: string): void => {
    const info = statSync(path);
    if (info.isDirectory()) {
      for (const name of readdirSync(path).sort()) walk(join(path, name));
    } else if (info.isFile()) {
      files.push(path);
    }
  };
  for (const path of paths) walk(path);
  return files;
}

export function scanPaths(paths: string[], needles: Needle[]): { file: string; label: string }[] {
  const hits: { file: string; label: string }[] = [];
  const active = needles.filter((needle) => needle.value !== '');
  for (const file of collectFiles(paths)) {
    const text = readFileSync(file, 'utf8');
    for (const needle of active) {
      if (text.includes(needle.value)) hits.push({ file, label: needle.label });
    }
  }
  return hits;
}

// Values are labelled with the variable NAME only. Both credential files must exist and each must
// hold TRICOUNT_APP_ID and TRICOUNT_DEVICE_TOKEN; TRICOUNT_ALLOWED_TOKENS must yield a token in at
// least one of them. `problems` lists EVERY gap (file + variable name, never a value) so a run that
// did not check every secret fails closed.
function secretNeedles(root: string): { needles: Needle[]; problems: string[] } {
  const needles: Needle[] = [];
  const problems: string[] = [];
  let allowedTokens = 0;
  for (const relative of CREDENTIAL_FILES) {
    const path = resolve(root, relative);
    if (!existsSync(path)) {
      problems.push(`${relative}: file not found`);
      continue;
    }
    const parsed = parseEnv(readFileSync(path, 'utf8'));
    for (const name of ['TRICOUNT_APP_ID', 'TRICOUNT_DEVICE_TOKEN']) {
      const value = parsed[name]?.trim();
      if (value) needles.push({ label: name, value });
      else problems.push(`${relative}: ${name} is missing or empty`);
    }
    const tokens = readAllowedTokens(parsed);
    allowedTokens += tokens.size;
    for (const token of tokens) {
      needles.push({ label: 'TRICOUNT_ALLOWED_TOKENS', value: token });
    }
  }
  if (allowedTokens === 0) {
    problems.push('TRICOUNT_ALLOWED_TOKENS: no token in either credential file');
  }
  return { needles, problems };
}

const USAGE =
  'usage: node scripts/check-bundle.ts [--markers-only]\n' +
  '       node scripts/check-bundle.ts --secrets-only <path...>';

function main(argv: string[]): number {
  const flags = argv.filter((arg) => arg.startsWith('--'));
  const args = argv.filter((arg) => !arg.startsWith('--'));
  const unknown = flags.filter((flag) => flag !== '--secrets-only' && flag !== '--markers-only');
  const secretsOnly = flags.includes('--secrets-only');
  const markersOnly = flags.includes('--markers-only');
  if (
    unknown.length > 0 ||
    (secretsOnly && markersOnly) ||
    (secretsOnly && args.length === 0) ||
    (!secretsOnly && args.length > 0)
  ) {
    console.error(USAGE);
    return 2;
  }
  const root = process.cwd();

  let paths: string[];
  let needles: Needle[];
  if (secretsOnly) {
    paths = args.map((path) => resolve(root, path));
    needles = [];
  } else {
    const dist = resolve(root, 'dist');
    if (!existsSync(dist)) {
      console.error('dist/ not found, run vite build first');
      return 2;
    }
    paths = [dist];
    needles = GENERIC_MARKERS.map((marker) => ({ label: marker, value: marker }));
  }

  const missing = paths.filter((path) => !existsSync(path));
  if (missing.length > 0) {
    for (const path of missing) console.error(`path not found: ${path}`);
    return 2;
  }

  if (!markersOnly) {
    const secrets = secretNeedles(root);
    if (secrets.problems.length > 0) {
      console.error(
        'credential files are incomplete, so not every secret could be checked (fail closed):',
      );
      for (const problem of secrets.problems) console.error(`  ${problem}`);
      console.error(
        'run npm run register (production) and npm run register -- --out .private/tricount-creds.dev.env, ' +
          'add TRICOUNT_ALLOWED_TOKENS=<token> to the dev file, or pass --markers-only for dist/',
      );
      return 2;
    }
    needles = [...needles, ...secrets.needles];
  }

  const files = collectFiles(paths).length;
  if (files === 0) {
    console.error('no files were scanned (fail closed)');
    return 2;
  }
  const hits = scanPaths(paths, needles);
  if (hits.length > 0) {
    for (const hit of hits) console.log(`${hit.file}: ${hit.label}`);
    return 1;
  }
  if (markersOnly) {
    console.log(
      `clean (markers only: credential values NOT checked; ${files} files, ${needles.length} needles)`,
    );
  } else {
    console.log(`clean (${files} files, ${needles.length} needles)`);
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
