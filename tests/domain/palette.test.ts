import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PALETTE_IDS } from '../../src/domain/categories.ts';

// The colors of index.css are the source of the palette: every pill is white text on its color
// (bg-(--cat)), so each one must read at the WCAG AA ratio for normal text.
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const COLORS = new Map(
  [...css.matchAll(/\[data-cat="([a-z]+)"\]\s*\{\s*--cat:\s*(#[0-9a-f]{6});\s*\}/g)].map(
    (match) => [match[1] as string, match[2] as string] as const,
  ),
);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

describe('palette colors in index.css', () => {
  it('has one color rule per palette id and no other', () => {
    expect([...COLORS.keys()].sort()).toEqual([...PALETTE_IDS].sort());
  });

  it('gives every palette id its own color', () => {
    expect(new Set(COLORS.values()).size).toBe(PALETTE_IDS.length);
  });

  it.each([...PALETTE_IDS])('%s reads as white text at a contrast of at least 4.5:1', (id) => {
    const hex = COLORS.get(id);
    expect(hex).toBeDefined();
    expect(contrastWithWhite(hex as string)).toBeGreaterThanOrEqual(4.5);
  });
});
