import type { Locale, QuizLanguagePreference } from './types';

export const LOCALE_STORAGE_KEY = 'lektio_locale';
export const QUIZ_LANGUAGE_STORAGE_KEY = 'lektio_quiz_language';

export function getStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const val = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return val === 'de' ? 'de' : 'en';
  } catch {
    return 'en';
  }
}

export function setStoredLocale(locale: Locale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredQuizLanguage(): QuizLanguagePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const val = window.localStorage.getItem(QUIZ_LANGUAGE_STORAGE_KEY);
    if (val === 'de' || val === 'en' || val === 'auto') return val;
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function setStoredQuizLanguage(lang: QuizLanguagePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUIZ_LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}
