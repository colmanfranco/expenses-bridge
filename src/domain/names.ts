// Key of a name rule (D-09): NFD with combining marks removed, lower-cased, whitespace runs collapsed
// to one space and trimmed. Digits, punctuation and emoji are kept, so 'Nafta2' is not 'Nafta'.
// Stored rules are keyed by this string, so `toLowerCase` is used on purpose (not the locale-aware
// variant): the same text must give the same key on every device. Changing this later needs a
// storage migration that re-keys the saved rules.
export function nameKey(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Key to match Tricount's custom category text against category labels (D-04): the name key, then
// every character that is not a letter, a number or whitespace becomes a space, so '  Ocio 🎉 '
// matches 'Ocio'. Separate from `nameKey`, which keeps emoji (D-09).
export function labelKey(label: string): string {
  return nameKey(label)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
