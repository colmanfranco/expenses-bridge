export class AmountParseError extends Error {
  constructor(value: string) {
    super(`invalid amount: ${JSON.stringify(value)}`);
    this.name = 'AmountParseError';
  }
}

// Decimal string to integer minor units by string arithmetic only: "-395.00" gives -39500. No
// float parsing, so cent-exact totals cannot drift. More fraction digits than `decimals` is an
// error rather than a silent rounding.
export function parseDecimalToMinor(value: string, decimals = 2): number {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (match === null) throw new AmountParseError(value);
  const [, sign = '', whole = '', fraction = ''] = match;
  if (fraction.length > decimals) throw new AmountParseError(value);
  const minor = Number(whole + fraction.padEnd(decimals, '0'));
  if (!Number.isSafeInteger(minor)) throw new AmountParseError(value);
  return sign === '-' && minor !== 0 ? -minor : minor;
}
