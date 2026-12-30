import { describe, expect, it } from 'vitest';
import { tagsDataSchema } from '../../src/domain/tags.ts';
import { exportFileName, serializeTags, tagsFileSchema } from '../../src/domain/tagsFile.ts';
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
