// FNV-1a over the UTF-16 code units, as an unsigned 32-bit number. Deterministic on every device, which
// is all the palette needs (D-12). Not a security hash.
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return hash;
}
