import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  BookOpen,
  Check,
  KeyRound,
  Layers,
  LayoutDashboard,
  Monitor,
  Moon,
  Plus,
  Settings,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import { interpolate } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n/types';
import type { QuizSession } from '@/lib/schemas/quiz';
import { DATA_CHANGE_EVENT, storageRepo } from '@/lib/storage/tauri-sqlite';
import type { ThemePreference } from '@/lib/theme/theme';
import { cn } from '@/lib/utils';
import { AiAccountDialog } from './AiAccountDialog';
import { ConfirmDialog } from './ConfirmDialog';
import {
  useAiAccount,
  useAppUpdater,
  useI18n,
  useSessionDraft,
  useTheme,
} from './AppProviders';

function LanguageToggle({
  locale,
  onChange,
  label,
  fullWidth = false,
}: {
  locale: Locale;
  onChange: (next: Locale) => void;
  label: string;
  fullWidth?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center rounded-[6px] border border-border-subtle bg-canvas p-0.5',
        fullWidth && 'flex-1'
      )}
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
              'min-h-8 rounded-[4px] px-2 font-mono text-xs font-semibold uppercase transition-colors',
              fullWidth && 'flex-1',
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

function ThemeMenuButton({ openUp = false }: { openUp?: boolean }) {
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
    <div className="relative shrink-0" ref={menuRef}>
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
        className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-border-subtle bg-canvas text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
      >
        <ThemeIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t.nav.themeLabel}
          className={cn(
            'absolute z-50 w-36 rounded-[7px] border border-border-subtle bg-surface p-1 shadow-md',
            openUp ? 'bottom-full right-0 mb-1.5' : 'right-0 top-full mt-1.5'
          )}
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

export function AppSidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { locale, setLocale, t } = useI18n();
  const {
    aiConfig,
    setAiConfig,
    dialogOpen,
    dialogNotice,
    openAiDialog,
    closeAiDialog,
  } = useAiAccount();
  const { hasDraft } = useSessionDraft();
  const updater = useAppUpdater();
  const [savedQuizzes, setSavedQuizzes] = useState<QuizSession[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [deleteQuizTarget, setDeleteQuizTarget] = useState<QuizSession | null>(
    null
  );

  const handleDeleteQuiz = async () => {
    if (!deleteQuizTarget) return;
    const targetId = deleteQuizTarget.id;
    await storageRepo.deleteQuiz(targetId);
    setSavedQuizzes((prev) => prev.filter((q) => q.id !== targetId));
    setDeleteQuizTarget(null);
    if (
      pathname === `/quiz/${targetId}` ||
      pathname === `/quiz/${targetId}/results`
    ) {
      navigate('/');
    }
  };

  useEffect(() => {
    let active = true;
    const loadSidebarData = () => {
      storageRepo
        .listQuizzes()
        .then((qzs) => {
          if (active) setSavedQuizzes(qzs);
        })
        .catch(() => {
          // Keep current list on transient error
        });
      storageRepo
        .listDueReviewCards()
        .then((dueCards) => {
          if (active) setDueCount(dueCards.length);
        })
        .catch(() => {
          // Keep current due count on transient error
        });
    };

    loadSidebarData();
    window.addEventListener(DATA_CHANGE_EVENT, loadSidebarData);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, loadSidebarData);
    };
  }, [pathname]);

  const isConnected = Boolean(aiConfig?.aiConfigured);
  const aiButtonLabel = (() => {
    if (!aiConfig) return t.nav.aiAccount;
    if (aiConfig.aiConfigured && aiConfig.keyHint) {
      return `${t.nav.yourGemini} (${aiConfig.keyHint})`;
    }
    return t.nav.connectAi;
  })();

  const showDraftDot = hasDraft && pathname !== '/new';
  const hasUpdateDot = Boolean(updater.updateInfo?.updateAvailable);

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label={t.nav.sidebarAria}
        className="relative z-20 hidden w-52 shrink-0 flex-col border-r border-border-subtle bg-surface sm:flex md:w-56"
      >
        <div className="shrink-0 space-y-3 p-3">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-[6px] px-1.5 py-1 text-ink no-underline"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-accent-solid text-white">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Lektio</span>
          </Link>

          <Link
            to="/new"
            data-tour="new-session"
            className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[6px] bg-accent-solid px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.nav.newSession}</span>
            {showDraftDot && (
              <span
                aria-label={t.newSession.draftSavedHint}
                title={t.newSession.draftSavedHint}
                className="ml-auto h-2 w-2 shrink-0 rounded-full bg-white/90"
              />
            )}
          </Link>

          <nav aria-label={t.nav.primaryAria} className="space-y-1 pt-1">
            <Link
              to="/"
              data-tour="dashboard"
              className={cn(
                'flex min-h-9 items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-sm font-medium transition-colors',
                pathname === '/'
                  ? 'bg-accent-soft text-accent-text'
                  : 'text-ink-secondary hover:bg-canvas hover:text-ink'
              )}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.nav.dashboard}</span>
            </Link>

            <Link
              to="/review"
              data-tour="daily-review"
              className={cn(
                'flex min-h-9 items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-sm font-medium transition-colors',
                pathname === '/review'
                  ? 'bg-accent-soft text-accent-text'
                  : 'text-ink-secondary hover:bg-canvas hover:text-ink'
              )}
            >
              <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.v2Review.navLabel}</span>
              {dueCount > 0 && (
                <span className="ml-auto rounded-full bg-accent-solid px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-white">
                  {dueCount > 99 ? '99+' : dueCount}
                </span>
              )}
            </Link>

            <Link
              to="/privacy"
              className={cn(
                'flex min-h-9 items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-sm font-medium transition-colors',
                pathname === '/privacy'
                  ? 'bg-accent-soft text-accent-text'
                  : 'text-ink-secondary hover:bg-canvas hover:text-ink'
              )}
            >
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.nav.privacy}</span>
            </Link>
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border-t border-border-subtle px-3 py-2.5">
          <p className="px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            {t.nav.savedTests}
            {savedQuizzes.length > 0 ? ` (${savedQuizzes.length})` : ''}
          </p>

          {savedQuizzes.length === 0 ? (
            <p className="mt-2 px-1 text-xs text-ink-muted">
              {t.nav.noSavedTests}
            </p>
          ) : (
            <ul className="mt-2 space-y-1">
              {savedQuizzes.map((quiz) => {
                const targetTo =
                  quiz.status === 'completed'
                    ? `/quiz/${quiz.id}/results`
                    : `/quiz/${quiz.id}`;
                const isActive =
                  pathname === `/quiz/${quiz.id}` ||
                  pathname === `/quiz/${quiz.id}/results`;
                const answered = Object.keys(quiz.results).length;
                const scoreSum = Object.values(quiz.results).reduce(
                  (sum, r) => sum + r.score,
                  0
                );
                const pct =
                  quiz.questions.length > 0
                    ? Math.round((scoreSum / quiz.questions.length) * 100)
                    : 0;
                const modeLabel =
                  quiz.mode === 'exam'
                    ? t.dashboard.examMode
                    : t.dashboard.practiceMode;

                return (
                  <li key={quiz.id} className="group relative">
                    <Link
                      to={targetTo}
                      title={quiz.title}
                      className={cn(
                        'block rounded-[6px] px-2 py-1.5 pr-8 transition-colors',
                        isActive
                          ? 'bg-accent-soft text-accent-text'
                          : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                      )}
                    >
                      <span className="block truncate text-xs font-medium text-ink">
                        {quiz.title}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[10px] text-ink-muted">
                        {quiz.status === 'completed'
                          ? `${pct}% · ${modeLabel}`
                          : `${t.dashboard.inProgressLabel} · ${answered}/${quiz.questions.length}`}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteQuizTarget(quiz);
                      }}
                      title={t.v2Review.deleteTestAria}
                      aria-label={`${t.v2Review.deleteTestAria}: ${quiz.title}`}
                      className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[4px] text-ink-muted opacity-0 transition-all hover:bg-incorrect-bg hover:text-incorrect focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-border-subtle p-3">
          <button
            type="button"
            data-tour="ai-account"
            onClick={() => openAiDialog()}
            title={aiButtonLabel}
            className={cn(
              'flex min-h-9 w-full items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-xs font-medium transition-colors',
              isConnected
                ? 'border-correct-border bg-accent-soft text-accent-text hover:bg-accent-soft-hover'
                : 'border-partial-border bg-partial-bg text-partial hover:opacity-90'
            )}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{aiButtonLabel}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <LanguageToggle
              locale={locale}
              onChange={setLocale}
              label={t.nav.languageLabel}
              fullWidth
            />
            <ThemeMenuButton openUp />
          </div>

          <Link
            to="/settings"
            data-tour="settings"
            className={cn(
              'flex min-h-9 w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-sm font-medium transition-colors',
              pathname === '/settings'
                ? 'bg-accent-soft text-accent-text'
                : 'text-ink-secondary hover:bg-canvas hover:text-ink'
            )}
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.nav.settings}</span>
            {hasUpdateDot && (
              <span
                aria-label={t.nav.updateAvailableDot}
                title={t.nav.updateAvailableDot}
                className="ml-auto h-2 w-2 shrink-0 rounded-full bg-accent-solid"
              />
            )}
          </Link>
        </div>
      </aside>

      {/* Mobile Compact Header (< sm) */}
      <header className="shrink-0 border-b border-border-subtle bg-surface sm:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-1.5 text-ink no-underline"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-accent-solid text-white">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Lektio</span>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openAiDialog()}
              title={aiButtonLabel}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-[6px] border transition-colors',
                isConnected
                  ? 'border-correct-border bg-accent-soft text-accent-text'
                  : 'border-partial-border bg-partial-bg text-partial'
              )}
              aria-label={aiButtonLabel}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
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
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-[6px] border transition-colors',
                pathname === '/settings'
                  ? 'border-accent-border bg-accent-soft text-accent-text'
                  : 'border-border-subtle bg-canvas text-ink-secondary'
              )}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              to="/new"
              className="inline-flex h-9 items-center gap-1 rounded-[6px] bg-accent-solid px-2.5 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.nav.newSessionShort}</span>
            </Link>
          </div>
        </div>
      </header>

      <AiAccountDialog
        open={dialogOpen}
        config={aiConfig ?? null}
        initialNotice={dialogNotice}
        onClose={closeAiDialog}
        onUpdated={(next) => {
          setAiConfig(next);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteQuizTarget)}
        title={t.v2Review.deleteTestDialogTitle}
        description={
          deleteQuizTarget
            ? interpolate(t.v2Review.deleteTestDialogDesc, {
                title: deleteQuizTarget.title,
              })
            : ''
        }
        confirmLabel={t.v2Review.deleteTestConfirm}
        cancelLabel={t.common.cancel}
        onConfirm={() => void handleDeleteQuiz()}
        onCancel={() => setDeleteQuizTarget(null)}
      />
    </>
  );
}
