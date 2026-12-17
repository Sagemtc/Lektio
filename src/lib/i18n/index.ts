import { de } from './locales/de';
import { en, type TranslationDictionary } from './locales/en';
import type { Locale } from './types';

export const DICTIONARIES: Record<Locale, TranslationDictionary> = {
  en,
  de,
};

export function interpolate(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`
  );
}
