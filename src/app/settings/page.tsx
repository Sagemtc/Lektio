'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Check,
  Globe,
  KeyRound,
  Languages,
  MessageSquarePlus,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  Sun,
} from 'lucide-react';
import type { AiAccountConfig } from '@/components/AiAccountDialog';
import { AppHeader } from '@/components/AppHeader';
import { useI18n, useTheme } from '@/components/AppProviders';
import { FeedbackDialog } from '@/components/FeedbackDialog';
import { CookieSettingsDialog } from '@/components/legal/CookieSettingsDialog';
import { PrivacyDataControls } from '@/components/PrivacyDataControls';
import { SiteFooter } from '@/components/SiteFooter';
import type { Locale, QuizLanguagePreference } from '@/lib/i18n/types';
import type { StoredFeedbackEntry } from '@/lib/schemas/api';
import type { ThemePreference } from '@/lib/theme/theme';
import { cn } from '@/lib/utils';

export default function SettingsPage() {
  const { theme, systemDark, setTheme } = useTheme();
  const {
    locale,
    setLocale,
    preferredQuizLanguage,
    setPreferredQuizLanguage,
    t,
  } = useI18n();

  const [aiConfig, setAiConfig] = useState<AiAccountConfig | null>(null);
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [cookieDialogOpen, setCookieDialogOpen] = useState(false);
  const [feedbackDialogOpen, setFeedbackDialogOpen] = useState(false);
  const [feedbackEntries, setFeedbackEntries] = useState<
    StoredFeedbackEntry[] | null
  >(null);
  const [loadingInbox, setLoadingInbox] = useState(false);

  const canViewInbox = Boolean(
    aiConfig &&
      (aiConfig.authSource === 'owner_session' || !aiConfig.serverRequiresLogin)
  );

  const fetchFeedbackInbox = async () => {
    setLoadingInbox(true);
    try {
      const res = await fetch('/api/feedback');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.entries)) {
        setFeedbackEntries(data.entries);
      }
    } finally {
      setLoadingInbox(false);
    }
  };

  useEffect(() => {
    document.title = t.settings.pageTitle;
  }, [t.settings.pageTitle]);

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then((d) => setAiConfig(d))
      .catch(() => setAiConfig(null));
  }, []);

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

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <AppHeader
        aiConfig={aiConfig}
        onAccountChange={(next) => setAiConfig(next)}
        externalDialogOpen={aiDialogOpen}
        onExternalDialogClose={() => setAiDialogOpen(false)}
      />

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
          <p className="mt-1.5 text-sm text-ink-secondary">
            {t.settings.subtitle}
          </p>
        </div>

        <div className="mt-8 space-y-6">
          {/* Appearance */}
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
            <p className="mt-1 text-sm text-ink-secondary">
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
          </section>

          {/* Website Language & Default Quiz Language */}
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
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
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
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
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

          {/* AI Account */}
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
              <p className="mt-1 text-sm text-ink-secondary">
                {t.settings.aiAccountDesc}
              </p>
              {aiConfig && (
                <p className="mt-1.5 font-mono text-xs text-ink-muted">
                  {aiConfig.authSource === 'user_key'
                    ? `${t.nav.yourGemini} (${aiConfig.keyHint}) · ${aiConfig.model}`
                    : aiConfig.authSource === 'owner_session'
                      ? `${t.nav.ownerGemini} · ${aiConfig.model}`
                      : aiConfig.authSource === 'server_default'
                        ? `${t.nav.hostGemini} · ${aiConfig.model}`
                        : t.newSession.notConnectedHint}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAiDialogOpen(true)}
              className="min-h-10 shrink-0 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
            >
              {t.settings.manageAiAccount}
            </button>
          </section>

          {/* Privacy & Cookie Settings */}
          <section
            aria-labelledby="settings-privacy-heading"
            className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <h2
              id="settings-privacy-heading"
              className="flex items-center gap-2 text-base font-semibold text-ink"
            >
              <Shield className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>{t.settings.privacyTitle}</span>
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {t.settings.privacyDesc}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setCookieDialogOpen(true)}
                className="min-h-10 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
              >
                {t.settings.openCookieSettings}
              </button>
              <Link
                href="/legal/datenschutz"
                className="text-sm font-medium text-accent-text hover:underline"
              >
                {t.settings.viewPrivacyPolicy}
              </Link>
              <Link
                href="/legal/cookies"
                className="text-sm font-medium text-accent-text hover:underline"
              >
                {t.settings.viewCookiesPage}
              </Link>
            </div>
          </section>

          <PrivacyDataControls />

          {/* Feedback & Owner Inbox */}
          <section
            aria-labelledby="settings-feedback-heading"
            className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2
                  id="settings-feedback-heading"
                  className="flex items-center gap-2 text-base font-semibold text-ink"
                >
                  <MessageSquarePlus
                    className="h-4 w-4 text-accent-text"
                    aria-hidden="true"
                  />
                  <span>
                    {canViewInbox
                      ? t.feedback.ownerInboxTitle
                      : t.feedback.dialogTitle}
                  </span>
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  {canViewInbox
                    ? t.feedback.ownerInboxDesc
                    : t.feedback.dialogSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFeedbackDialogOpen(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-accent-border bg-accent-soft px-3.5 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                >
                  <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                  <span>{t.feedback.triggerGeneral}</span>
                </button>

                {canViewInbox && (
                  <button
                    type="button"
                    disabled={loadingInbox}
                    onClick={fetchFeedbackInbox}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50"
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        loadingInbox && 'animate-spin'
                      )}
                      aria-hidden="true"
                    />
                    <span>{t.feedback.loadInbox}</span>
                  </button>
                )}
              </div>
            </div>

            {canViewInbox && feedbackEntries !== null && (
              <div className="mt-4 border-t border-border-subtle pt-4">
                {feedbackEntries.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    {t.feedback.ownerInboxEmpty}
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {feedbackEntries.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-[6px] border border-border-subtle bg-canvas p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                          <span className="rounded-[4px] bg-subtle px-2 py-0.5 font-medium text-ink">
                            {entry.category}
                          </span>
                          <span>
                            {new Date(entry.createdAt).toLocaleString(
                              locale === 'de' ? 'de-AT' : 'en-GB'
                            )}
                          </span>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-ink">
                          {entry.message}
                        </p>
                        {entry.context?.questionText && (
                          <p className="mt-2 border-l-2 border-border-strong pl-2.5 text-xs italic text-ink-secondary">
                            {entry.context.questionText}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      <CookieSettingsDialog
        open={cookieDialogOpen}
        onClose={() => setCookieDialogOpen(false)}
      />

      <FeedbackDialog
        open={feedbackDialogOpen}
        onClose={() => setFeedbackDialogOpen(false)}
        initialCategory="improvement"
      />

      <SiteFooter />
    </div>
  );
}
