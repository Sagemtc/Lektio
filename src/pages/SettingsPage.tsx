import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Check,
  Compass,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Languages,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  Sun,
} from 'lucide-react';
import {
  useAiAccount,
  useAppUpdater,
  useI18n,
  useOnboarding,
  useTheme,
} from '@/components/AppProviders';
import { PrivacyDataControls } from '@/components/PrivacyDataControls';
import { SiteFooter } from '@/components/SiteFooter';
import { interpolate } from '@/lib/i18n';
import type { Locale, QuizLanguagePreference } from '@/lib/i18n/types';
import { GITHUB_ISSUES_URL, openExternalUrl } from '@/lib/tauri/commands';
import {
  ACCENT_COLORS,
  ACCENT_SWATCHES,
  type ThemePreference,
} from '@/lib/theme/theme';
import { cn } from '@/lib/utils';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { theme, resolvedTheme, systemDark, setTheme, accent, setAccent } =
    useTheme();
  const {
    locale,
    setLocale,
    preferredQuizLanguage,
    setPreferredQuizLanguage,
    t,
  } = useI18n();
  const { aiConfig, refreshAiConfig, openAiDialog } = useAiAccount();
  const updater = useAppUpdater();
  const { openOnboarding } = useOnboarding();

  useEffect(() => {
    document.title = t.settings.pageTitle;
  }, [t.settings.pageTitle]);

  const themeCards: Array<{
    value: ThemePreference;
    title: string;
    desc: string;
    icon: typeof Sun;
  }> = [
    {
      value: 'light',
      title: t.settings.themeLight,
      desc: t.settings.themeLightDesc,
      icon: Sun,
    },
    {
      value: 'dark',
      title: t.settings.themeDark,
      desc: t.settings.themeDarkDesc,
      icon: Moon,
    },
    {
      value: 'system',
      title: t.settings.themeSystem,
      desc: `${t.settings.themeSystemDesc} (${
        systemDark ? t.nav.themeCurrentDark : t.nav.themeCurrentLight
      })`,
      icon: Monitor,
    },
  ];

  const quizLangOptions: Array<{
    value: QuizLanguagePreference;
    label: string;
  }> = [
    { value: 'auto', label: t.newSession.quizLangAuto },
    { value: 'de', label: t.newSession.quizLangDe },
    { value: 'en', label: t.newSession.quizLangEn },
  ];

  const updateStatusText = (() => {
    switch (updater.status) {
      case 'checking':
        return t.updater.statusChecking;
      case 'up_to_date':
        return interpolate(t.updater.statusUpToDate, {
          version: updater.appVersion,
        });
      case 'available':
      case 'installing':
        return updater.updateInfo
          ? `${interpolate(t.updater.statusAvailable, {
              version: updater.updateInfo.latestVersion,
            })} ${
              updater.updateInfo.willRestart
                ? t.updater.availableDescRestart
                : interpolate(t.updater.availableDescDownload, {
                    version: updater.updateInfo.latestVersion,
                  })
            }`
          : '';
      case 'error':
        return `${t.updater.statusFailed}${updater.error ? ` (${updater.error})` : ''}`;
      default:
        return `${t.updater.currentVersion}: v${updater.appVersion}`;
    }
  })();

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="border-b border-border-subtle pb-5">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            {t.settings.eyebrow}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t.settings.heading}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {t.settings.subtitle}
          </p>
        </div>

        <div className="mt-7 space-y-5">
          <section
            aria-labelledby="settings-appearance-heading"
            className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <h2
              id="settings-appearance-heading"
              className="text-base font-semibold text-ink"
            >
              {t.settings.appearanceTitle}
            </h2>
            <p className="mt-0.5 text-sm text-ink-secondary">
              {t.settings.appearanceDesc}
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {themeCards.map((card) => {
                const Icon = card.icon;
                const active = theme === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTheme(card.value)}
                    className={cn(
                      'flex flex-col items-start rounded-[7px] border p-4 text-left transition-colors',
                      active
                        ? 'border-accent-border bg-accent-soft'
                        : 'border-border-subtle bg-canvas hover:border-border-strong'
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon
                        className={cn(
                          'h-4 w-4',
                          active ? 'text-accent-text' : 'text-ink-secondary'
                        )}
                        aria-hidden="true"
                      />
                      {active && (
                        <Check
                          className="h-4 w-4 text-accent-text"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="mt-2.5 text-sm font-semibold text-ink">
                      {card.title}
                    </span>
                    <span className="mt-0.5 text-xs text-ink-secondary">
                      {card.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 border-t border-border-subtle pt-5">
              <h3 className="text-sm font-semibold text-ink">
                {t.settings.accentTitle}
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {t.settings.accentDesc}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {ACCENT_COLORS.map((color) => {
                  const active = accent === color;
                  const swatch =
                    resolvedTheme === 'dark'
                      ? ACCENT_SWATCHES[color].dark
                      : ACCENT_SWATCHES[color].light;
                  return (
                    <button
                      key={color}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setAccent(color)}
                      className={cn(
                        'flex min-h-10 items-center justify-between gap-2 rounded-[6px] border px-3 py-2 text-left text-sm font-medium transition-colors',
                        active
                          ? 'border-accent-border bg-accent-soft text-accent-text'
                          : 'border-border-subtle bg-canvas text-ink hover:border-border-strong'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: swatch }}
                          className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15"
                        />
                        <span className="truncate">
                          {t.settings.accents[color]}
                        </span>
                      </span>
                      {active && (
                        <Check
                          className="h-4 w-4 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section
            aria-labelledby="settings-language-heading"
            className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <h2
                  id="settings-language-heading"
                  className="flex items-center gap-2 text-base font-semibold text-ink"
                >
                  <Globe className="h-4 w-4 text-accent-text" aria-hidden="true" />
                  <span>{t.settings.websiteLangTitle}</span>
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {t.settings.websiteLangDesc}
                </p>

                <div className="mt-3 flex gap-2">
                  {(
                    [
                      ['en', 'English (EN)'],
                      ['de', 'Deutsch (DE)'],
                    ] as Array<[Locale, string]>
                  ).map(([val, label]) => {
                    const active = locale === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLocale(val)}
                        className={cn(
                          'min-h-10 flex-1 rounded-[6px] border px-3 py-2 text-sm font-medium transition-colors',
                          active
                            ? 'border-accent-border bg-accent-soft text-accent-text'
                            : 'border-border-subtle bg-canvas text-ink hover:border-border-strong'
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  {t.settings.langNote}
                </p>
              </div>

              <div>
                <label
                  htmlFor="settings-quiz-lang"
                  className="flex items-center gap-2 text-base font-semibold text-ink"
                >
                  <Languages
                    className="h-4 w-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <span>{t.settings.quizLangTitle}</span>
                </label>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {t.settings.quizLangDesc}
                </p>
                <select
                  id="settings-quiz-lang"
                  value={preferredQuizLanguage}
                  onChange={(e) =>
                    setPreferredQuizLanguage(
                      e.target.value as QuizLanguagePreference
                    )
                  }
                  className="mt-3 min-h-10 w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink"
                >
                  {quizLangOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="settings-updates-heading"
            className="flex flex-col justify-between gap-4 rounded-[8px] border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div>
              <h2
                id="settings-updates-heading"
                className="flex items-center gap-2 text-base font-semibold text-ink"
              >
                <Download
                  className="h-4 w-4 text-accent-text"
                  aria-hidden="true"
                />
                <span>{t.updater.settingsTitle}</span>
                <span className="rounded-[4px] bg-subtle px-2 py-0.5 font-mono text-xs font-normal text-ink-secondary">
                  v{updater.appVersion}
                </span>
              </h2>
              <p
                className={cn(
                  'mt-1 text-sm',
                  updater.status === 'error'
                    ? 'text-incorrect'
                    : updater.status === 'available'
                      ? 'text-accent-text'
                      : 'text-ink-secondary'
                )}
              >
                {updateStatusText}
              </p>
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={updater.autoUpdateEnabled}
                  onChange={(e) => updater.setAutoUpdateEnabled(e.target.checked)}
                  className="h-4 w-4 accent-accent-solid"
                />
                <span>
                  <span className="font-medium text-ink">
                    {t.updater.autoCheckLabel}
                  </span>{' '}
                  — {t.updater.autoCheckDesc}
                </span>
              </label>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {updater.updateInfo?.updateAvailable && (
                <button
                  type="button"
                  disabled={updater.status === 'installing'}
                  onClick={() => void updater.installNow()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-60"
                >
                  {updater.status === 'installing' ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>{t.updater.installing}</span>
                    </>
                  ) : (
                    <span>
                      {updater.updateInfo.canAutoInstall
                        ? t.updater.installRestart
                        : t.updater.downloadUpdate}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                disabled={
                  updater.status === 'checking' ||
                  updater.status === 'installing'
                }
                onClick={() => void updater.checkNow()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50"
              >
                <RefreshCw
                  className={cn(
                    'h-4 w-4',
                    updater.status === 'checking' && 'animate-spin'
                  )}
                  aria-hidden="true"
                />
                <span>
                  {updater.status === 'checking'
                    ? t.updater.checkingButton
                    : updater.status === 'error'
                      ? t.updater.retryButton
                      : t.updater.checkButton}
                </span>
              </button>
            </div>
          </section>

          <section
            aria-labelledby="settings-ai-heading"
            className="flex flex-col justify-between gap-4 rounded-[8px] border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div>
              <h2
                id="settings-ai-heading"
                className="flex items-center gap-2 text-base font-semibold text-ink"
              >
                <KeyRound
                  className="h-4 w-4 text-accent-text"
                  aria-hidden="true"
                />
                <span>{t.settings.aiAccountTitle}</span>
              </h2>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {t.settings.aiAccountDesc}
              </p>
              {aiConfig && (
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  {aiConfig.aiConfigured && aiConfig.keyHint
                    ? `${t.nav.yourGemini} (${aiConfig.keyHint}) · ${aiConfig.model}`
                    : t.newSession.notConnectedHint}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => openAiDialog()}
              className="min-h-10 shrink-0 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
            >
              {t.settings.manageAiAccount}
            </button>
          </section>

          <section
            aria-labelledby="settings-privacy-heading"
            className="flex flex-col justify-between gap-4 rounded-[8px] border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div>
              <h2
                id="settings-privacy-heading"
                className="flex items-center gap-2 text-base font-semibold text-ink"
              >
                <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <span>{t.settings.privacyTitle}</span>
              </h2>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {t.settings.privacyDesc}
              </p>
            </div>

            <Link
              to="/privacy"
              className="inline-flex min-h-10 shrink-0 items-center rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              {t.settings.viewPrivacyPolicy}
            </Link>
          </section>

          <PrivacyDataControls onDataCleared={() => void refreshAiConfig()} />

          <section
            aria-labelledby="settings-welcome-heading"
            className="flex flex-col justify-between gap-4 rounded-[8px] border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div>
              <h2
                id="settings-welcome-heading"
                className="flex items-center gap-2 text-base font-semibold text-ink"
              >
                <Compass
                  className="h-4 w-4 text-accent-text"
                  aria-hidden="true"
                />
                <span>{t.settings.welcomeGuideTitle}</span>
              </h2>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {t.settings.welcomeGuideDesc}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                navigate('/');
                openOnboarding();
              }}
              className="min-h-10 shrink-0 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              {t.settings.replayWelcomeGuide}
            </button>
          </section>

          <section
            aria-labelledby="settings-feedback-heading"
            className="flex flex-col justify-between gap-4 rounded-[8px] border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div>
              <h2
                id="settings-feedback-heading"
                className="text-base font-semibold text-ink"
              >
                {t.feedback.settingsTitle}
              </h2>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {t.feedback.settingsDesc}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void openExternalUrl(GITHUB_ISSUES_URL)}
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              <span>{t.feedback.triggerGeneral}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
