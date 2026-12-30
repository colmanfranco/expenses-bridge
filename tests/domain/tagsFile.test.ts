import { describe, expect, it } from 'vitest';
import {
  assignName,
  confirmSuggestions,
  createCategory,
  EMPTY_TAGS,
  setException,
  tagsDataSchema,
  updateCategory,
} from '../../src/domain/tags.ts';
import {
  exportFileName,
  importCounts,
  parseTagsFile,
  serializeTags,
  TAGS_FILE_MAX_BYTES,
  tagsFileSchema,
} from '../../src/domain/tagsFile.ts';
import storedFixture from '../fixtures/tags.v1.json';
import fileFixture from '../fixtures/tags-file.v1.json';

const tags = tagsDataSchema.parse(storedFixture.state.byToken.tSYNTH12345);
const EXPORTED_AT = '2026-12-30T10:00:00.000Z';

describe('serializeTags and exportFileName (STOR-02)', () => {
  it('writes the committed v1 envelope for the synthetic tags', () => {
    const text = serializeTags(tags, EXPORTED_AT);
    expect(tagsFileSchema.parse(JSON.parse(text))).toEqual(tagsFileSchema.parse(fileFixture));
    expect(JSON.parse(text)).toEqual(fileFixture);
  });

  it('holds no share token, member name or amount', () => {
    const text = serializeTags(tags, EXPORTED_AT);
    expect(text).not.toContain('tSYNTH12345');
    expect(text).not.toContain('Persona A');
    expect(text).not.toContain('amount');
  });

  it('names the file after the day', () => {
    expect(exportFileName('2026-12-30')).toBe('expenses-bridge-tags-2026-12-30.json');
  });
});

const fixtureText = JSON.stringify(fileFixture);
const envelope = (version: number, data: unknown) =>
  JSON.stringify({ app: 'expenses-bridge', kind: 'tags', version, exportedAt: EXPORTED_AT, data });
const emptyData = { customCategories: [], nameRules: {}, exceptions: {}, excluded: [] };

describe('parseTagsFile (STOR-02, STOR-01)', () => {
  it('reads the committed v1 file into the fixture data', () => {
    expect(parseTagsFile(fixtureText)).toEqual({ ok: true, data: fileFixture.data });
  });

  it('refuses text over the byte cap, counting UTF-8 bytes', () => {
    expect(parseTagsFile('x'.repeat(TAGS_FILE_MAX_BYTES + 1))).toEqual({
      ok: false,
      reason: 'too-large',
    });
    // 400000 euro signs are 400000 characters but 1200000 bytes.
    expect(parseTagsFile('€'.repeat(400_000))).toEqual({ ok: false, reason: 'too-large' });
  });

  it('tells text that is not JSON from JSON of the wrong shape', () => {
    expect(parseTagsFile('no es json')).toEqual({ ok: false, reason: 'unreadable' });
    expect(parseTagsFile('[]')).toEqual({ ok: false, reason: 'shape' });
    expect(parseTagsFile('null')).toEqual({ ok: false, reason: 'shape' });
    expect(parseTagsFile(JSON.stringify({ app: 'other', kind: 'tags', version: 1 }))).toEqual({
      ok: false,
      reason: 'shape',
    });
  });

  it('names a file from a newer app version, whatever else it holds', () => {
    expect(parseTagsFile(envelope(2, emptyData))).toEqual({ ok: false, reason: 'newer-version' });
    expect(parseTagsFile(envelope(2, 'future shape'))).toEqual({
      ok: false,
      reason: 'newer-version',
    });
  });

  it('refuses a label of 41 code points but accepts 40', () => {
    const category = (label: string) => ({
      id: 'cus:00000000-0000-4000-8000-000000000002',
      label,
      color: 'teal',
    });
    const withLabel = (label: string) =>
      envelope(1, { ...emptyData, customCategories: [category(label)] });
    expect(parseTagsFile(withLabel('😀'.repeat(41)))).toEqual({ ok: false, reason: 'shape' });
    // A letter keeps the label valid for the form, which refuses an emoji-only one (WR-04).
    expect(parseTagsFile(withLabel(`a${'😀'.repeat(39)}`)).ok).toBe(true);
  });

  describe('custom categories the category form would refuse (WR-04)', () => {
    const ID_1 = 'cus:00000000-0000-4000-8000-000000000001';
    const ID_2 = 'cus:00000000-0000-4000-8000-000000000002';
    const cat = (id: string, label: string) => ({ id, label, color: 'teal' });
    const parseWith = (...categories: ReturnType<typeof cat>[]) =>
      parseTagsFile(envelope(1, { ...emptyData, customCategories: categories }));

    it.each([
      ['a blank label', [cat(ID_1, '   ')]],
      ['an emoji-only label', [cat(ID_1, '🎉🎉')]],
      ['a predefined name', [cat(ID_1, 'Ocio')]],
      ['a predefined name in another case', [cat(ID_1, ' ocio ')]],
      ['Sin categoría', [cat(ID_1, 'Sin categoría')]],
      ['the same label twice', [cat(ID_1, 'Mascotas'), cat(ID_2, 'mascotas')]],
      ['the same id twice', [cat(ID_1, 'Mascotas'), cat(ID_1, 'Plantas')]],
    ])('refuses %s', (_name, categories) => {
      expect(parseWith(...categories)).toEqual({ ok: false, reason: 'categories' });
    });

    it('accepts distinct, valid custom categories', () => {
      expect(parseWith(cat(ID_1, 'Mascotas'), cat(ID_2, 'Plantas')).ok).toBe(true);
    });

    it('re-imports what the app writes through the store actions', () => {
      let written = EMPTY_TAGS;
      written = createCategory(written, { id: ID_1, label: 'Mascotas', color: 'teal' });
      written = createCategory(written, { id: ID_2, label: 'Plantas 🌱', color: 'blue' });
      written = updateCategory(written, ID_1, { label: 'Gatos', color: 'pink' });
      expect(parseTagsFile(serializeTags(written, EXPORTED_AT))).toEqual({
        ok: true,
        data: written,
      });
    });
  });

  it('refuses a rule or an exception that points to an unknown custom category', () => {
    const missing = 'cus:00000000-0000-4000-8000-0000000000ff';
    expect(parseTagsFile(envelope(1, { ...emptyData, nameRules: { lorem: missing } }))).toEqual({
      ok: false,
      reason: 'dangling',
    });
    expect(parseTagsFile(envelope(1, { ...emptyData, exceptions: { 'e-1': missing } }))).toEqual({
      ok: false,
      reason: 'dangling',
    });
    expect(
      parseTagsFile(envelope(1, { ...emptyData, nameRules: { lorem: 'none', ipsum: 'std:hogar' } }))
        .ok,
    ).toBe(true);
  });

  it('refuses a rule that points to an unknown predefined id', () => {
    expect(parseTagsFile(envelope(1, { ...emptyData, nameRules: { lorem: 'std:nope' } }))).toEqual({
      ok: false,
      reason: 'dangling',
    });
  });

  it('drops a __proto__ key and keeps constructor as an own key', () => {
    const text =
      '{"app":"expenses-bridge","kind":"tags","version":1,"exportedAt":"x","data":' +
      '{"customCategories":[],"nameRules":{"__proto__":"std:hogar","constructor":"std:ocio"},' +
      '"exceptions":{},"excluded":[]}}';
    const result = parseTagsFile(text);
    if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
    expect(Object.hasOwn(result.data.nameRules, 'constructor')).toBe(true);
    expect(Object.hasOwn(result.data.nameRules, '__proto__')).toBe(false);
    expect(result.data.nameRules.constructor).toBe('std:ocio');
  });

  it('never throws, whatever the text', () => {
    for (const text of ['', '{', '"x"', '1', '{"version":1}', '\u0000']) {
      expect(() => parseTagsFile(text)).not.toThrow();
    }
  });

  it('parses the same text to deep-equal data, and exports re-import cleanly', () => {
    expect(parseTagsFile(fixtureText)).toEqual(parseTagsFile(fixtureText));
    expect(parseTagsFile(serializeTags(tags, EXPORTED_AT))).toEqual({ ok: true, data: tags });
  });
});

describe('importCounts', () => {
  it('counts rules, exceptions and custom categories', () => {
    expect(importCounts(tags)).toEqual({ rules: 3, exceptions: 1, categories: 1 });
    expect(importCounts(tagsDataSchema.parse(emptyData))).toEqual({
      rules: 0,
      exceptions: 0,
      categories: 0,
    });
  });
});

// WR-03: whatever the writers accept must survive serialize -> parse, so no key is silently lost.
describe('writer and validator agree on special keys (WR-03)', () => {
  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])(
    'a rule or exception keyed %s is either refused or comes back from an export',
    (key) => {
      const written = confirmSuggestions(
        setException(assignName(EMPTY_TAGS, key, 'std:ocio'), key, 'std:hogar'),
        [{ nameKey: key, categoryId: 'std:salud' }],
      );
      const result = parseTagsFile(serializeTags(written, EXPORTED_AT));
      expect(result).toEqual({ ok: true, data: written });
    },
  );
});
