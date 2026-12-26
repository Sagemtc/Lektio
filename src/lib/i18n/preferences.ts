import type { Locale, QuizLanguagePreference } from './types';

export const LOCALE_STORAGE_KEY = 'lektio_locale';
export const QUIZ_LANGUAGE_STORAGE_KEY = 'lektio_quiz_language';
export const AUTO_UPDATE_STORAGE_KEY = 'lektio_auto_update';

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

export function getStoredAutoUpdateEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setStoredAutoUpdateEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}
