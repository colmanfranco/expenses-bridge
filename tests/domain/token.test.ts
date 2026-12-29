import { describe, expect, it } from 'vitest';
import { parseTricountInput } from '../../src/domain/token.ts';

describe('parseTricountInput', () => {
  it.each([
    ['a bare token', 'tSYNTH12345', 'tSYNTH12345'],
    ['a tricount.com link', 'https://tricount.com/tSYNTH12345', 'tSYNTH12345'],
    ['a www.tricount.com link', 'https://www.tricount.com/tSYNTH12345', 'tSYNTH12345'],
    [
      'a link with a language prefix and trailing slash',
      'https://tricount.com/es/tSYNTH12345/',
      'tSYNTH12345',
    ],
    ['a link with a query and a hash', 'https://tricount.com/tSYNTH12345?x=1#h', 'tSYNTH12345'],
    ['surrounding spaces', '  https://tricount.com/tSYNTH12345  ', 'tSYNTH12345'],
    ['a bare token with surrounding spaces', '  tSYNTH12345 ', 'tSYNTH12345'],
    ['a mixed-case token (case preserved)', 'tAbCdEf123', 'tAbCdEf123'],
    [
      'a mixed-case token in a link (case preserved)',
      'https://tricount.com/tAbCdEf123',
      'tAbCdEf123',
    ],
  ])('accepts %s', (_label, input, expected) => {
    expect(parseTricountInput(input)).toBe(expected);
  });

  it.each([
    ['a foreign host', 'https://evil.example/tSYNTH12345'],
    ['a look-alike host', 'https://tricount.com.evil.example/tSYNTH12345'],
    ['a too-short token', 'tABC'],
    ['an empty string', ''],
    ['whitespace only', '   '],
    ['an upper-case first letter', 'TSYNTH12345'],
    ['a link without a token segment', 'https://tricount.com/'],
  ])('returns null for %s', (_label, input) => {
    expect(parseTricountInput(input)).toBeNull();
  });
});
