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

// Values are labelled with the variable NAME only.
function secretNeedles(root: string): Needle[] {
  const needles: Needle[] = [];
  for (const relative of CREDENTIAL_FILES) {
    const path = resolve(root, relative);
    if (!existsSync(path)) continue;
    const parsed = parseEnv(readFileSync(path, 'utf8'));
    for (const name of ['TRICOUNT_APP_ID', 'TRICOUNT_DEVICE_TOKEN']) {
      const value = parsed[name]?.trim();
      if (value) needles.push({ label: name, value });
    }
    for (const token of readAllowedTokens(parsed)) {
      needles.push({ label: 'TRICOUNT_ALLOWED_TOKENS', value: token });
    }
  }
  return needles;
}

function main(argv: string[]): number {
  const secretsOnlyIndex = argv.indexOf('--secrets-only');
  const secretsOnly = secretsOnlyIndex >= 0;
  const root = process.cwd();

  let paths: string[];
  let needles: Needle[];
  if (secretsOnly) {
    paths = argv.slice(secretsOnlyIndex + 1).map((path) => resolve(root, path));
    needles = secretNeedles(root);
  } else {
    const dist = resolve(root, 'dist');
    if (!existsSync(dist)) {
      console.error('dist/ not found, run vite build first');
      return 2;
    }
    paths = [dist];
    needles = [
      ...GENERIC_MARKERS.map((marker) => ({ label: marker, value: marker })),
      ...secretNeedles(root),
    ];
  }

  const files = collectFiles(paths).length;
  const hits = scanPaths(paths, needles);
  if (hits.length === 0) {
    console.log(`clean (${files} files, ${needles.length} needles)`);
    return 0;
  }
  for (const hit of hits) console.log(`${hit.file}: ${hit.label}`);
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
