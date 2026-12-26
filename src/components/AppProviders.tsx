import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { DICTIONARIES } from '@/lib/i18n';
import type { TranslationDictionary } from '@/lib/i18n/locales/en';
import {
  AUTO_UPDATE_STORAGE_KEY,
  LOCALE_STORAGE_KEY,
  QUIZ_LANGUAGE_STORAGE_KEY,
  setStoredAutoUpdateEnabled,
  setStoredLocale,
  setStoredQuizLanguage,
} from '@/lib/i18n/preferences';
import type { Locale, QuizLanguagePreference } from '@/lib/i18n/types';
import {
  hasCompletedOnboarding,
  markOnboardingCompleted,
} from '@/lib/onboarding/state';
import {
  clearDraftFromSessionStorage,
  createDefaultSessionDraft,
  hasActiveSessionDraft,
  loadDraftFromSessionStorage,
  saveDraftToSessionStorage,
  type NewSessionDraft,
} from '@/lib/session/draft';
import {
  checkForUpdates,
  getAiAccountStatus,
  getAppVersion,
  installUpdate,
  isTauriRuntime,
  openExternalUrl,
  type DesktopAiAccountStatus,
  type UpdateCheckResult,
} from '@/lib/tauri/commands';
import {
  ACCENT_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyAccentToDom,
  applyThemeToDom,
  isAccentColor,
  resolveTheme,
  setAccentPreference,
  setThemePreference,
  type AccentColor,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme/theme';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemDark: boolean;
  setTheme: (next: ThemePreference) => void;
  accent: AccentColor;
  setAccent: (next: AccentColor) => void;
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  preferredQuizLanguage: QuizLanguagePreference;
  setPreferredQuizLanguage: (next: QuizLanguagePreference) => void;
  t: TranslationDictionary;
}

interface AiAccountContextValue {
  aiConfig: DesktopAiAccountStatus | null;
  setAiConfig: (next: DesktopAiAccountStatus | null) => void;
  refreshAiConfig: () => Promise<void>;
  dialogOpen: boolean;
  dialogNotice: string | null;
  openAiDialog: (notice?: string | null) => void;
  closeAiDialog: () => void;
}

type DraftUpdater =
  | Partial<NewSessionDraft>
  | ((prev: NewSessionDraft) => NewSessionDraft);

interface SessionDraftContextValue {
  draft: NewSessionDraft;
  updateDraft: (updater: DraftUpdater) => void;
  resetDraft: () => void;
  hasDraft: boolean;
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up_to_date'
  | 'installing'
  | 'error';

interface UpdateContextValue {
  status: UpdateStatus;
  appVersion: string;
  updateInfo: UpdateCheckResult | null;
  error: string | null;
  dismissed: boolean;
  autoUpdateEnabled: boolean;
  setAutoUpdateEnabled: (next: boolean) => void;
  checkNow: () => Promise<void>;
  installNow: () => Promise<void>;
  dismiss: () => void;
}

interface OnboardingContextValue {
  open: boolean;
  openOnboarding: () => void;
  completeOnboarding: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const I18nContext = createContext<I18nContextValue | null>(null);
const AiAccountContext = createContext<AiAccountContextValue | null>(null);
const SessionDraftContext = createContext<SessionDraftContextValue | null>(null);
const UpdateContext = createContext<UpdateContextValue | null>(null);
const OnboardingContext = createContext<OnboardingContextValue | null>(null);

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

  const accent = useSyncExternalStore<AccentColor>(
    subscribePrefs,
    () => {
      const val = window.localStorage.getItem(ACCENT_STORAGE_KEY);
      return isAccentColor(val) ? val : 'forest';
    },
    () => 'forest'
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

  const autoUpdateEnabled = useSyncExternalStore<boolean>(
    subscribePrefs,
    () => window.localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) !== '0',
    () => true
  );

  const [aiConfig, setAiConfig] = useState<DesktopAiAccountStatus | null>(null);
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiDialogNotice, setAiDialogNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<NewSessionDraft>(
    () => loadDraftFromSessionStorage() ?? createDefaultSessionDraft()
  );

  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [appVersion, setAppVersion] = useState('2.1.1');
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && !hasCompletedOnboarding()
  );

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    applyAccentToDom(accent);
  }, [accent]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    saveDraftToSessionStorage(draft);
  }, [draft]);

  const refreshAiConfig = useCallback(async () => {
    try {
      const data = await getAiAccountStatus();
      setAiConfig(data);
    } catch {
      setAiConfig(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAiAccountStatus()
      .then((data) => {
        if (active) setAiConfig(data);
      })
      .catch(() => {
        if (active) setAiConfig(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const openAiDialog = useCallback((notice?: string | null) => {
    setAiDialogNotice(notice ?? null);
    setAiDialogOpen(true);
  }, []);

  const closeAiDialog = useCallback(() => {
    setAiDialogOpen(false);
    setAiDialogNotice(null);
  }, []);

  const runUpdateCheck = useCallback(async (userInitiated: boolean) => {
    if (!isTauriRuntime()) return;
    setUpdateStatus('checking');
    setUpdateError(null);
    try {
      const result = await checkForUpdates();
      setAppVersion(result.currentVersion);
      setUpdateInfo(result);
      if (result.updateAvailable) {
        setUpdateStatus('available');
        if (userInitiated) setUpdateDismissed(false);
      } else {
        setUpdateStatus('up_to_date');
      }
    } catch (err) {
      setUpdateStatus('error');
      setUpdateError(
        err instanceof Error ? err.message : 'Could not check for updates.'
      );
    }
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void getAppVersion()
      .then((ver) => setAppVersion(ver))
      .catch(() => undefined);

    if (!autoUpdateEnabled) return;
    const timer = window.setTimeout(() => {
      void runUpdateCheck(false);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [runUpdateCheck, autoUpdateEnabled]);

  const setAutoUpdateEnabled = useCallback((next: boolean) => {
    setStoredAutoUpdateEnabled(next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const checkNow = useCallback(async () => {
    await runUpdateCheck(true);
  }, [runUpdateCheck]);

  const installNow = useCallback(async () => {
    if (!updateInfo) return;
    setUpdateError(null);
    if (updateInfo.canAutoInstall) {
      setUpdateStatus('installing');
      try {
        await installUpdate();
      } catch (err) {
        setUpdateStatus('available');
        setUpdateError(
          err instanceof Error ? err.message : 'Update installation failed.'
        );
      }
      return;
    }

    try {
      await openExternalUrl(updateInfo.releaseUrl);
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : 'Could not open release page.'
      );
    }
  }, [updateInfo]);

  const dismissUpdate = useCallback(() => {
    setUpdateDismissed(true);
  }, []);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemePreference(next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const setAccent = useCallback((next: AccentColor) => {
    setAccentPreference(next);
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

  const updateDraft = useCallback((updater: DraftUpdater) => {
    setDraft((prev) =>
      typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
    );
  }, []);

  const resetDraft = useCallback(() => {
    clearDraftFromSessionStorage();
    setDraft(createDefaultSessionDraft());
  }, []);

  const openOnboarding = useCallback(() => {
    setOnboardingOpen(true);
  }, []);

  const completeOnboarding = useCallback(() => {
    markOnboardingCompleted();
    setOnboardingOpen(false);
  }, []);

  const hasDraft = useMemo(() => hasActiveSessionDraft(draft), [draft]);
  const resolvedTheme = resolveTheme(theme, systemDark);
  const t = DICTIONARIES[locale];

  const aiAccountValue = useMemo<AiAccountContextValue>(
    () => ({
      aiConfig,
      setAiConfig,
      refreshAiConfig,
      dialogOpen: aiDialogOpen,
      dialogNotice: aiDialogNotice,
      openAiDialog,
      closeAiDialog,
    }),
    [
      aiConfig,
      refreshAiConfig,
      aiDialogOpen,
      aiDialogNotice,
      openAiDialog,
      closeAiDialog,
    ]
  );

  const draftValue = useMemo<SessionDraftContextValue>(
    () => ({ draft, updateDraft, resetDraft, hasDraft }),
    [draft, updateDraft, resetDraft, hasDraft]
  );

  const updateValue = useMemo<UpdateContextValue>(
    () => ({
      status: updateStatus,
      appVersion,
      updateInfo,
      error: updateError,
      dismissed: updateDismissed,
      autoUpdateEnabled,
      setAutoUpdateEnabled,
      checkNow,
      installNow,
      dismiss: dismissUpdate,
    }),
    [
      updateStatus,
      appVersion,
      updateInfo,
      updateError,
      updateDismissed,
      autoUpdateEnabled,
      setAutoUpdateEnabled,
      checkNow,
      installNow,
      dismissUpdate,
    ]
  );

  const onboardingValue = useMemo<OnboardingContextValue>(
    () => ({
      open: onboardingOpen,
      openOnboarding,
      completeOnboarding,
    }),
    [onboardingOpen, openOnboarding, completeOnboarding]
  );

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, systemDark, setTheme, accent, setAccent }}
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
        <AiAccountContext.Provider value={aiAccountValue}>
          <SessionDraftContext.Provider value={draftValue}>
            <UpdateContext.Provider value={updateValue}>
              <OnboardingContext.Provider value={onboardingValue}>
                {children}
              </OnboardingContext.Provider>
            </UpdateContext.Provider>
          </SessionDraftContext.Provider>
        </AiAccountContext.Provider>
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

// eslint-disable-next-line react-refresh/only-export-components
export function useAiAccount(): AiAccountContextValue {
  const ctx = useContext(AiAccountContext);
  if (!ctx) {
    throw new Error('useAiAccount must be used inside AppProviders');
  }
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSessionDraft(): SessionDraftContextValue {
  const ctx = useContext(SessionDraftContext);
  if (!ctx) {
    throw new Error('useSessionDraft must be used inside AppProviders');
  }
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppUpdater(): UpdateContextValue {
  const ctx = useContext(UpdateContext);
  if (!ctx) {
    throw new Error('useAppUpdater must be used inside AppProviders');
  }
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error('useOnboarding must be used inside AppProviders');
  }
  return ctx;
}
