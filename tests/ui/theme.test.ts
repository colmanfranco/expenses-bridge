import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PALETTE_IDS, type PaletteId } from '../../src/domain/categories.ts';
import { THEME_KEY } from '../../src/storage/theme.ts';

// Pins the light and dark theme tokens of src/index.css against the UI-SPEC (Color, "Dark mode
// mechanism" and "Chart colors" tables, D-16, D-17). jsdom does not evaluate media queries, so the
// source text is the thing under test; the built CSS is checked by the task's verify command.
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

// The body of the first block that starts with `opener {`, braces balanced.
function block(source: string, opener: string): string {
  const start = source.indexOf(opener);
  if (start < 0) throw new Error(`no block: ${opener}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`unbalanced block: ${opener}`);
}

function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name && value) out[name] = value.trim().toLowerCase();
  }
  return out;
}

const themeStatic = declarations(block(css, '@theme static'));
const darkMedia = block(css, '@media (prefers-color-scheme: dark)');
const darkRoot = declarations(block(darkMedia, ':root'));

const DARK_CHART: Record<PaletteId, string> = {
  red: '#c84e4e',
  orange: '#c7501f',
  amber: '#b95d18',
  lime: '#58841d',
  green: '#238849',
  teal: '#27847d',
  cyan: '#26829b',
  blue: '#4a71e0',
  indigo: '#7068d7',
  purple: '#9a53d9',
  pink: '#cb467d',
  stone: '#797571',
  navy: '#6275ad',
  fuchsia: '#a859ae',
  brown: '#a16854',
  olive: '#6a8051',
  maroon: '#ab627f',
  charcoal: '#b4b4bb',
  ocean: '#507d97',
  violet: '#896ab9',
};

describe('theme tokens', () => {
  it('declares the four light tokens in the static theme', () => {
    expect(themeStatic).toMatchObject({
      '--color-surface': '#ffffff',
      '--color-accent': '#000000',
      '--color-on-accent': '#ffffff',
      '--color-danger': '#b91c1c',
      '--color-year-a': '#5b6b82',
      '--color-year-b': '#9a6bd8',
      '--color-payer-0': '#0f9b8e',
      '--color-payer-1': '#e0661a',
    });
  });

  it('overrides surface, accent, on-accent and danger in the dark media block', () => {
    expect(darkRoot).toMatchObject({
      '--color-surface': '#111827',
      '--color-accent': '#f3f4f6',
      '--color-on-accent': '#111827',
      '--color-danger': '#dc2626',
      '--color-year-a': '#93a1b7',
      '--color-year-b': '#b491e8',
      '--color-payer-0': '#2cc3b2',
      '--color-payer-1': '#f49a4c',
    });
  });

  it('re-themes the gray, red, amber and blue steps in the dark media block', () => {
    expect(darkRoot).toMatchObject({
      '--color-gray-50': '#1f2937',
      '--color-gray-100': '#1f2937',
      '--color-gray-200': '#374151',
      '--color-gray-300': '#4b5563',
      '--color-gray-400': '#6b7280',
      '--color-gray-500': '#9ca3af',
      '--color-gray-600': '#9ca3af',
      '--color-gray-700': '#d1d5db',
      '--color-gray-900': '#f3f4f6',
      '--color-red-50': '#450a0a',
      '--color-red-300': '#991b1b',
      '--color-red-700': '#fca5a5',
      '--color-red-800': '#fecaca',
      '--color-amber-800': '#fcd34d',
      '--color-blue-700': '#60a5fa',
    });
  });

  it('follows the system scheme for native controls and the page canvas', () => {
    expect(css).toMatch(/:root\s*\{\s*color-scheme:\s*light dark;/);
    expect(css).toMatch(
      /body\s*\{\s*background-color:\s*var\(--color-surface\);\s*color:\s*var\(--color-gray-900\);/,
    );
    expect(html).toContain('<meta name="color-scheme" content="light dark"');
  });

  it('keeps the light chart shade equal to the pill color', () => {
    expect(css).toMatch(/\[data-cat\]\s*\{\s*--cat-chart:\s*var\(--cat\);/);
  });

  it.each(PALETTE_IDS)('gives palette id %s its dark chart shade', (id) => {
    const rules = darkMedia.match(new RegExp(`\\[data-cat="${id}"\\]\\s*\\{([^}]*)\\}`));
    expect(rules, `no dark [data-cat="${id}"] rule`).not.toBeNull();
    expect(declarations(rules?.[1] ?? '')['--cat-chart']).toBe(DARK_CHART[id]);
  });

  it('has a dark shade only for real palette ids', () => {
    const ids = [...darkMedia.matchAll(/\[data-cat="([a-z]+)"\]/g)].map((match) => match[1]);
    expect(ids.sort()).toEqual([...PALETTE_IDS].sort());
  });
});

// D-22: the header button forces a mode with data-theme on <html>. The forced-dark rules repeat the
// media block's tokens, so these tests fail when the two copies drift apart.
const FORCED_DARK = ':root[data-theme="dark"]';
const forcedDarkRoot = declarations(block(css, `${FORCED_DARK} {`));

describe('forced theme (data-theme)', () => {
  it('keeps the forced dark tokens equal to the media block tokens', () => {
    expect(Object.keys(forcedDarkRoot).length).toBeGreaterThan(20);
    expect(forcedDarkRoot).toEqual(darkRoot);
  });

  it.each(PALETTE_IDS)('gives forced dark palette id %s the media block shade', (id) => {
    const forced = css.match(
      new RegExp(`:root\\[data-theme="dark"\\] \\[data-cat="${id}"\\]\\s*\\{([^}]*)\\}`),
    );
    expect(forced, `no forced dark [data-cat="${id}"] rule`).not.toBeNull();
    expect(declarations(forced?.[1] ?? '')['--cat-chart']).toBe(DARK_CHART[id]);
  });

  it('forces color-scheme light and dark', () => {
    expect(css).toMatch(/:root\[data-theme="light"\]\s*\{\s*color-scheme:\s*light;/);
    expect(css).toMatch(/:root\[data-theme="dark"\]\s*\{\s*color-scheme:\s*dark;/);
  });

  it('lets a forced Claro beat a dark system: the media tokens skip data-theme="light"', () => {
    expect(darkMedia).toContain(':root:not([data-theme="light"]) {');
    expect(darkMedia).not.toMatch(/^\s*:root\s*\{/m);
  });

  it('reads the same key in the inline script as the app stores', () => {
    expect(THEME_KEY).toBe('eb:theme');
    expect(html).toContain(`localStorage.getItem('${THEME_KEY}')`);
  });

  it('runs a classic inline script in head before the module script, accepting only light and dark', () => {
    const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
    const script = head.match(/<script>([\s\S]*?)<\/script>/);
    expect(script, 'no classic inline script in head').not.toBeNull();
    const body = script?.[1] ?? '';
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('type="module"'));
    expect(body).toContain('try');
    expect(body).toMatch(/===\s*'light'/);
    expect(body).toMatch(/===\s*'dark'/);
    expect(body).toContain('dataset.theme');
  });

  it('declares the dark custom variant after the forced dark rules and the first dark media block', () => {
    const variant = css.indexOf('@custom-variant dark');
    expect(variant).toBeGreaterThan(css.lastIndexOf(`${FORCED_DARK} [data-cat=`));
    expect(variant).toBeGreaterThan(css.indexOf('@media (prefers-color-scheme: dark)'));
    expect(css).toContain('[data-theme="dark"] *');
    expect(css).toContain(':root:not([data-theme="light"]) *');
  });
});
