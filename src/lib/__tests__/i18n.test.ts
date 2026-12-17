import { describe, expect, it } from 'vitest';
import { DICTIONARIES, interpolate } from '@/lib/i18n';
import { de } from '@/lib/i18n/locales/de';
import { en } from '@/lib/i18n/locales/en';

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj === 'string') return [prefix];
  if (Array.isArray(obj)) {
    return obj.flatMap((item, idx) => collectKeys(item, `${prefix}[${idx}]`));
  }
  if (obj && typeof obj === 'object') {
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
      collectKeys(v, prefix ? `${prefix}.${k}` : k)
    );
  }
  return [];
}

describe('i18n translation dictionaries', () => {
  it('has identical keys in English and German dictionaries', () => {
    const enKeys = collectKeys(en).sort();
    const deKeys = collectKeys(de).sort();
    expect(deKeys).toEqual(enKeys);
    expect(Object.keys(DICTIONARIES)).toEqual(['en', 'de']);
  });

  it('interpolates template placeholders cleanly', () => {
    expect(interpolate('Hello {name}, {count} items', { name: 'Ada', count: 3 })).toBe(
      'Hello Ada, 3 items'
    );
  });
});
