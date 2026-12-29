// Single token pattern shared by the browser paste box and the proxy gate.
// Never change a token's case anywhere: tokens are case-sensitive.
export const TOKEN_PATTERN = /^t[A-Za-z0-9]{6,64}$/;

export function isValidToken(s: string): boolean {
  return TOKEN_PATTERN.test(s);
}
