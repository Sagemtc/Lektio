import { Link, useLocation } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  KeyRound,
  Monitor,
  Moon,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import type { Locale } from '@/lib/i18n/types';
import type { ThemePreference } from '@/lib/theme/theme';
import { cn } from '@/lib/utils';
import { AiAccountDialog } from './AiAccountDialog';
import type { DesktopAiAccountStatus } from '@/lib/tauri/commands';
import { useAiAccount, useI18n, useSessionDraft, useTheme } from './AppProviders';

interface AppHeaderProps {
  aiConfig?: DesktopAiAccountStatus | null;
  onAccountChange?: (next: DesktopAiAccountStatus) => void;
  externalDialogOpen?: boolean;
  externalDialogNotice?: string | null;
  onExternalDialogClose?: () => void;
}

function LanguageToggle({
  locale,
  onChange,
  label,
}: {
  locale: Locale;
  onChange: (next: Locale) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 items-center rounded-[6px] border border-border-subtle bg-canvas p-0.5"
    >
      {(['en', 'de'] as const).map((code) => {
        const active = locale === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(code)}
            className={cn(
              'min-h-8 rounded-[4px] px-2 font-mono text-xs font-semibold uppercase transition-colors sm:min-h-[34px] sm:px-2.5',
              active
                ? 'bg-accent-solid text-white'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}

function ThemeMenuButton() {
  const { t } = useI18n();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const ThemeIcon =
    theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: 'light', label: t.nav.themeLight, icon: Sun },
    { value: 'dark', label: t.nav.themeDark, icon: Moon },
    { value: 'system', label: t.nav.themeSystem, icon: Monitor },
  ];

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t.nav.themeLabel}: ${theme}`}
        title={`${t.nav.themeLabel}: ${
          theme === 'light'
            ? t.nav.themeLight
            : theme === 'dark'
              ? t.nav.themeDark
              : t.nav.themeSystem
        }`}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-border-subtle bg-canvas text-ink-secondary transition-colors hover:border-border-strong hover:text-ink sm:h-10 sm:w-10"
      >
        <ThemeIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t.nav.themeLabel}
          className="absolute right-0 z-50 mt-1.5 w-40 rounded-[7px] border border-border-subtle bg-surface p-1 shadow-sm"
        >
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setTheme(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-[5px] px-2.5 py-2 text-left text-xs font-medium transition-colors',
                  active
                    ? 'bg-accent-soft text-accent-text'
                    : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                )}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AppHeader({
  aiConfig: aiConfigProp,
  onAccountChange,
  externalDialogOpen,
  externalDialogNotice,
  onExternalDialogClose,
}: AppHeaderProps) {
  const { pathname } = useLocation();
  const { locale, setLocale, t } = useI18n();
  const { aiConfig: contextAiConfig, setAiConfig: setContextAiConfig } =
    useAiAccount();
  const { hasDraft } = useSessionDraft();
  const [internalOpen, setInternalOpen] = useState(false);

  const aiConfig = aiConfigProp !== undefined ? aiConfigProp : contextAiConfig;
  const isDialogOpen = Boolean(externalDialogOpen || internalOpen);

  const handleClose = () => {
    setInternalOpen(false);
    onExternalDialogClose?.();
  };

  const buttonLabel = (() => {
    if (!aiConfig) return t.nav.aiAccount;
    if (aiConfig.aiConfigured && aiConfig.keyHint) {
      return `${t.nav.yourGemini} (${aiConfig.keyHint})`;
    }
    return t.nav.connectAi;
  })();

  const isConnected = Boolean(aiConfig?.aiConfigured);
  const showDraftDot = hasDraft && pathname !== '/new';

  return (
    <>
      <header className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-1.5 text-ink no-underline sm:gap-2"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-accent-solid text-white sm:h-8 sm:w-8">
                <BookOpen
                  className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                  aria-hidden="true"
                />
              </span>
              <span className="text-sm font-semibold tracking-tight sm:text-base">
                Lektio
              </span>
            </Link>

            <nav
              aria-label={t.nav.primaryAria}
              className="hidden items-center gap-1 sm:flex"
            >
              <Link
                to="/"
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors',
                  pathname === '/'
                    ? 'bg-subtle text-ink'
                    : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                )}
              >
                {t.nav.dashboard}
              </Link>
            </nav>
          </div>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={() => setInternalOpen(true)}
              title={buttonLabel}
              className={cn(
                'inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors',
                isConnected
                  ? 'border-correct-border bg-accent-soft text-accent-text hover:bg-accent-soft-hover'
                  : 'border-partial-border bg-partial-bg text-partial hover:opacity-90'
              )}
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[140px] truncate">{buttonLabel}</span>
            </button>

            <LanguageToggle
              locale={locale}
              onChange={setLocale}
              label={t.nav.languageLabel}
            />

            <ThemeMenuButton />

            <Link
              to="/settings"
              aria-label={t.nav.settings}
              title={t.nav.settingsTooltip}
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-[6px] border transition-colors',
                pathname === '/settings'
                  ? 'border-accent-border bg-accent-soft text-accent-text'
                  : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
              )}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              to="/new"
              className="relative inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-accent-solid px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.nav.newSession}</span>
              {showDraftDot && (
                <span
                  aria-label={t.newSession.draftSavedHint}
                  title={t.newSession.draftSavedHint}
                  className="ml-0.5 h-2 w-2 rounded-full bg-white/90"
                />
              )}
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
            <LanguageToggle
              locale={locale}
              onChange={setLocale}
              label={t.nav.languageLabel}
            />

            <Link
              to="/new"
              className="relative inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded-[6px] bg-accent-solid px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.nav.newSession}</span>
              {showDraftDot && (
                <span
                  aria-label={t.newSession.draftSavedHint}
                  title={t.newSession.draftSavedHint}
                  className="h-1.5 w-1.5 rounded-full bg-white/90"
                />
              )}
            </Link>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border-subtle bg-canvas/70 px-3 py-1.5 sm:hidden">
          <Link
            to="/"
            className={cn(
              'inline-flex min-h-9 items-center rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors',
              pathname === '/'
                ? 'bg-subtle text-ink'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            )}
          >
            {t.nav.dashboard}
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInternalOpen(true)}
              title={buttonLabel}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-medium transition-colors',
                isConnected
                  ? 'border-correct-border bg-accent-soft text-accent-text hover:bg-accent-soft-hover'
                  : 'border-partial-border bg-partial-bg text-partial hover:opacity-90'
              )}
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[130px] truncate">{buttonLabel}</span>
            </button>

            <ThemeMenuButton />

            <Link
              to="/settings"
              aria-label={t.nav.settings}
              title={t.nav.settingsTooltip}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-[6px] border transition-colors',
                pathname === '/settings'
                  ? 'border-accent-border bg-accent-soft text-accent-text'
                  : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
              )}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <AiAccountDialog
        open={isDialogOpen}
        config={aiConfig ?? null}
        initialNotice={externalDialogNotice}
        onClose={handleClose}
        onUpdated={(next) => {
          setContextAiConfig(next);
          onAccountChange?.(next);
        }}
      />
    </>
  );
}
