'use client';

import { FeedbackDialog } from '@/components/FeedbackDialog';
import type { FeedbackCategory, FeedbackContext } from '@/lib/schemas/api';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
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

interface FeedbackDialogOptions {
  initialCategory?: FeedbackCategory;
  questionContext?: FeedbackContext;
}

interface FeedbackDialogContextValue {
  openFeedback: (options?: FeedbackDialogOptions) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const I18nContext = createContext<I18nContextValue | null>(null);
const FeedbackDialogContext = createContext<FeedbackDialogContextValue | null>(
  null
);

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

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] =
    useState<FeedbackCategory>('improvement');
  const [feedbackContext, setFeedbackContext] = useState<
    FeedbackContext | undefined
  >(undefined);

  const openFeedback = useCallback((options?: FeedbackDialogOptions) => {
    setFeedbackCategory(options?.initialCategory ?? 'improvement');
    setFeedbackContext(options?.questionContext);
    setFeedbackOpen(true);
  }, []);

  const closeFeedback = useCallback(() => {
    setFeedbackOpen(false);
  }, []);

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
        <FeedbackDialogContext.Provider value={{ openFeedback }}>
          {children}
          <FeedbackDialog
            open={feedbackOpen}
            onClose={closeFeedback}
            initialCategory={feedbackCategory}
            questionContext={feedbackContext}
          />
        </FeedbackDialogContext.Provider>
      </I18nContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside AppProviders');
  }
  return ctx;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside AppProviders');
  }
  return ctx;
}

export function useFeedbackDialog(): FeedbackDialogContextValue {
  const ctx = useContext(FeedbackDialogContext);
  if (!ctx) {
    throw new Error('useFeedbackDialog must be used inside AppProviders');
  }
  return ctx;
}
