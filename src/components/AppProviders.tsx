import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { DICTIONARIES } from '@/lib/i18n';
import type { TranslationDictionary } from '@/lib/i18n/locales/en';
import {
  LOCALE_STORAGE_KEY,
  QUIZ_LANGUAGE_STORAGE_KEY,
  setStoredLocale,
  setStoredQuizLanguage,
} from '@/lib/i18n/preferences';
import type { Locale, QuizLanguagePreference } from '@/lib/i18n/types';
import {
  THEME_STORAGE_KEY,
  applyThemeToDom,
  resolveTheme,
  setThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme/theme';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemDark: boolean;
  setTheme: (next: ThemePreference) => void;
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  preferredQuizLanguage: QuizLanguagePreference;
  setPreferredQuizLanguage: (next: QuizLanguagePreference) => void;
  t: TranslationDictionary;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const I18nContext = createContext<I18nContextValue | null>(null);

const PREF_EVENT = 'lektio:prefs-change';

function subscribePrefs(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(PREF_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PREF_EVENT, callback);
  };
}

function subscribeSystemDark(callback: () => void) {
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore<ThemePreference>(
    subscribePrefs,
    () => {
      const val = window.localStorage.getItem(THEME_STORAGE_KEY);
      return val === 'light' || val === 'dark' ? val : 'system';
    },
    () => 'system'
  );

  const systemDark = useSyncExternalStore<boolean>(
    subscribeSystemDark,
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => false
  );

  const locale = useSyncExternalStore<Locale>(
    subscribePrefs,
    () =>
      window.localStorage.getItem(LOCALE_STORAGE_KEY) === 'de' ? 'de' : 'en',
    () => 'en'
  );

  const preferredQuizLanguage = useSyncExternalStore<QuizLanguagePreference>(
    subscribePrefs,
    () => {
      const val = window.localStorage.getItem(QUIZ_LANGUAGE_STORAGE_KEY);
      return val === 'de' || val === 'en' || val === 'auto' ? val : 'auto';
    },
    () => 'auto'
  );

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemePreference(next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setStoredLocale(next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const setPreferredQuizLanguage = useCallback(
    (next: QuizLanguagePreference) => {
      setStoredQuizLanguage(next);
      window.dispatchEvent(new Event(PREF_EVENT));
    },
    []
  );

  const resolvedTheme = resolveTheme(theme, systemDark);
  const t = DICTIONARIES[locale];

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, systemDark, setTheme }}
    >
      <I18nContext.Provider
        value={{
          locale,
          setLocale,
          preferredQuizLanguage,
          setPreferredQuizLanguage,
          t,
        }}
      >
        {children}
      </I18nContext.Provider>
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside AppProviders');
  }
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside AppProviders');
  }
  return ctx;
}
