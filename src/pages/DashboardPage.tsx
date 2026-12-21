import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Flame,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  PenLine,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAiAccount, useI18n } from '@/components/AppProviders';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SiteFooter } from '@/components/SiteFooter';
import { SourceModeBadge } from '@/components/StatusBadge';
import {
  createDemoReviewCards,
  createDemoStudyGuide,
} from '@/lib/demo/mastery-demo';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import { interpolate } from '@/lib/i18n';
import { createRetryMistakesSession, getMissedQuestions } from '@/lib/quiz/retry';
import type { LearningCollection } from '@/lib/schemas/document';
import type { ReviewCard } from '@/lib/schemas/mastery';
import type { QuizSession } from '@/lib/schemas/quiz';
import {
  computeCollectionReadiness,
  computeGlobalStudyMetrics,
} from '@/lib/study/readiness';
import type { DashboardStats } from '@/lib/storage/repository';
import { DATA_CHANGE_EVENT, storageRepo } from '@/lib/storage/tauri-sqlite';
import { GITHUB_ISSUES_URL, openExternalUrl } from '@/lib/tauri/commands';
import { formatDuration } from '@/lib/utils';

export default function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { locale, t } = useI18n();
  const { aiConfig, openAiDialog } = useAiAccount();

  const [collections, setCollections] = useState<LearningCollection[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSession[]>([]);
  const [reviewCards, setReviewCards] = useState<ReviewCard[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<LearningCollection | null>(
    null
  );
  const [deleteQuizTarget, setDeleteQuizTarget] = useState<QuizSession | null>(
    null
  );

  const handleDeleteQuiz = async () => {
    if (!deleteQuizTarget) return;
    await storageRepo.deleteQuiz(deleteQuizTarget.id);
    setDeleteQuizTarget(null);
    await loadData();
  };

  const loadData = useCallback(async () => {
    try {
      const [cols, qzs, st, cards] = await Promise.all([
        storageRepo.listCollections(),
        storageRepo.listQuizzes(),
        storageRepo.getDashboardStats(),
        storageRepo.listReviewCards(),
      ]);
      setCollections(cols);
      setQuizzes(qzs);
      setStats(st);
      setReviewCards(cards);
    } catch {
      // Keep current state if reload fails transiently.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = t.dashboard.pageTitle;
  }, [t.dashboard.pageTitle]);

  useEffect(() => {
    let active = true;
    const fetchDashboard = () => {
      Promise.all([
        storageRepo.listCollections(),
        storageRepo.listQuizzes(),
        storageRepo.getDashboardStats(),
        storageRepo.listReviewCards(),
      ])
        .then(([cols, qzs, st, cards]) => {
          if (!active) return;
          setCollections(cols);
          setQuizzes(qzs);
          setStats(st);
          setReviewCards(cards);
        })
        .catch(() => {
          // Keep current state if reload fails transiently.
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    fetchDashboard();
    window.addEventListener(DATA_CHANGE_EVENT, fetchDashboard);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, fetchDashboard);
    };
  }, [location.key]);

  const handleLoadDemo = async () => {
    const demoCollection = createDemoCollection();
    const demoQuiz = createDemoQuizSession({ collection: demoCollection });
    const demoGuide = createDemoStudyGuide(demoCollection, locale);
    const demoCards = createDemoReviewCards(demoCollection);
    await storageRepo.saveCollection(demoCollection);
    await storageRepo.saveQuiz(demoQuiz);
    await storageRepo.saveStudyGuide(demoGuide);
    await storageRepo.saveReviewCardsBatch(demoCards);
    navigate(`/quiz/${demoQuiz.id}`);
  };

  const handleDeleteCollection = async () => {
    if (!deleteTarget) return;
    await storageRepo.deleteCollection(deleteTarget.id);
    setDeleteTarget(null);
    await loadData();
  };

  const handleRetryQuizMistakes = async (quiz: QuizSession) => {
    const retryQuiz = createRetryMistakesSession(
      quiz,
      interpolate(t.results.retryQuizTitle, { title: quiz.collectionTitle })
    );
    if (!retryQuiz) return;
    await storageRepo.saveQuiz(retryQuiz);
    navigate(`/quiz/${retryQuiz.id}`);
  };

  const inProgressQuiz = quizzes.find((q) => q.status === 'in_progress');
  const recentQuizzes = quizzes.slice(0, 6);
  const globalMetrics = computeGlobalStudyMetrics(
    collections,
    quizzes,
    reviewCards
  );
  const hasCommandCenterData =
    collections.length > 0 &&
    ((stats && (stats.completedQuizzes > 0 || stats.inProgressQuizzes > 0)) ||
      reviewCards.length > 0);

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {loading && <h1 className="visually-hidden">{t.dashboard.heading}</h1>}
        {!loading && collections.length > 0 && (
          <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                {t.dashboard.eyebrow}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t.dashboard.heading}
              </h1>
            </div>

            {inProgressQuiz && (
              <Link
                to={`/quiz/${inProgressQuiz.id}`}
                className="inline-flex min-h-10 items-center gap-2 self-start rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover sm:self-auto"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t.dashboard.resumeQuiz}</span>
              </Link>
            )}
          </div>
        )}

        {!loading &&
          collections.length > 0 &&
          aiConfig &&
          !aiConfig.aiConfigured && (
            <div className="mt-5 flex flex-col justify-between gap-3 rounded-[8px] border border-partial-border bg-partial-bg px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5 text-sm">
                <FlaskConical
                  className="h-4 w-4 shrink-0 text-partial"
                  aria-hidden="true"
                />
                <span className="font-semibold text-partial">
                  {t.dashboard.connectBannerTitle}
                </span>
                <span className="hidden text-ink-secondary sm:inline">
                  — {t.dashboard.connectBannerDesc}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAiDialog()}
                  className="min-h-9 rounded-[6px] bg-accent-solid px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover"
                >
                  {t.dashboard.connectAiButton}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadDemo()}
                  className="min-h-9 rounded-[6px] border border-partial-border bg-surface px-3 py-1.5 text-xs font-medium text-partial transition-colors hover:bg-subtle"
                >
                  {t.dashboard.tryDemoButton}
                </button>
              </div>
            </div>
          )}

        {hasCommandCenterData && (
          <section
            aria-label={t.dashboard.statsAria}
            className="mt-5 grid grid-cols-1 divide-y divide-border-subtle rounded-[8px] border border-border-subtle bg-surface sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0"
          >
            {/* Study Streak */}
            <div className="p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                <Flame
                  className="h-3.5 w-3.5 text-partial"
                  aria-hidden="true"
                />
                <span>{t.v2Review.streakLabel}</span>
              </p>
              <p className="mt-1 font-mono text-2xl font-medium text-ink">
                {globalMetrics.streakDays > 0
                  ? interpolate(t.v2Review.streakDays, {
                      count: globalMetrics.streakDays,
                    })
                  : t.v2Review.streakDaysZero}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {t.v2Review.streakHint}
              </p>
            </div>

            {/* Due Reviews */}
            <div className="p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
                <Layers
                  className="h-3.5 w-3.5 text-accent-text"
                  aria-hidden="true"
                />
                <span>{t.v2Review.dueReviewsLabel}</span>
              </p>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <p className="font-mono text-2xl font-medium text-ink">
                  {globalMetrics.totalDueCards}
                </p>
                {globalMetrics.totalDueCards > 0 && (
                  <Link
                    to="/review"
                    className="inline-flex items-center gap-1 rounded-[5px] border border-accent-border bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                  >
                    <span>{t.v2Review.reviewNow}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {globalMetrics.totalDueCards > 0
                  ? interpolate(t.v2Review.cardsCount, {
                      count: reviewCards.length,
                    })
                  : t.v2Review.caughtUpShort}
              </p>
            </div>

            {/* Overall Readiness & Accuracy */}
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t.v2Review.readinessLabel}
              </p>
              <p className="mt-1 font-mono text-2xl font-medium text-ink">
                {stats && stats.completedQuizzes > 0
                  ? `${globalMetrics.overallReadiness}%`
                  : reviewCards.length > 0
                    ? `${globalMetrics.overallReadiness}%`
                    : '—'}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {stats && stats.completedQuizzes > 0
                  ? interpolate(t.v2Review.avgAccuracyLabel, {
                      accuracy: globalMetrics.averageAccuracy,
                    })
                  : t.dashboard.acrossCompleted}
              </p>
            </div>

            {/* Priority Weak Topics / Confident Mistakes */}
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t.v2Review.priorityGapsLabel}
              </p>
              {(stats?.weakTopics.length ?? 0) > 0 ||
              globalMetrics.totalConfidentMistakes > 0 ? (
                <div className="mt-1.5 space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(stats?.weakTopics.length ?? 0) > 0 && (
                      <span className="rounded-[4px] border border-incorrect-border bg-incorrect-bg px-2 py-0.5 text-xs font-medium text-incorrect">
                        {interpolate(t.v2Review.weakTopicsCount, {
                          count: stats?.weakTopics.length ?? 0,
                        })}
                      </span>
                    )}
                    {globalMetrics.totalConfidentMistakes > 0 && (
                      <span className="rounded-[4px] border border-partial-border bg-partial-bg px-2 py-0.5 text-xs font-medium text-partial">
                        {interpolate(t.v2Review.confidentMistakesCount, {
                          count: globalMetrics.totalConfidentMistakes,
                        })}
                      </span>
                    )}
                  </div>
                  {(stats?.weakTopics.length ?? 0) > 0 && (
                    <p className="truncate text-xs text-ink-secondary">
                      {stats?.weakTopics
                        .slice(0, 2)
                        .map((item) => item.topic)
                        .join(', ')}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-sm text-ink-secondary">
                  {stats && stats.completedQuizzes > 0
                    ? t.v2Review.noGapsHint
                    : t.dashboard.completeQuizHint}
                </p>
              )}
            </div>
          </section>
        )}

        {loading ? (
          <div className="mt-8 space-y-3" aria-busy="true">
            <div className="h-24 animate-pulse rounded-[8px] border border-border-subtle bg-surface" />
            <div className="h-24 animate-pulse rounded-[8px] border border-border-subtle bg-surface" />
          </div>
        ) : collections.length === 0 ? (
          <div className="space-y-5">
            <section className="rounded-[8px] border border-border-subtle bg-surface p-6 sm:p-8">
              <p className="font-mono text-xs uppercase tracking-wider text-accent-text">
                {t.dashboard.emptyEyebrow}
              </p>
              <h1 className="mt-1.5 max-w-xl text-2xl font-semibold tracking-tight text-ink sm:text-[2rem]">
                {t.dashboard.emptyTitle}
              </h1>
              <p className="mt-2 max-w-xl text-sm text-ink-secondary">
                {t.dashboard.emptyDesc}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link
                  to="/new"
                  className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t.dashboard.emptyUploadCta}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLoadDemo()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
                >
                  <FlaskConical
                    className="h-4 w-4 text-partial"
                    aria-hidden="true"
                  />
                  <span>{t.dashboard.loadSampleCta}</span>
                </button>
                {aiConfig && !aiConfig.aiConfigured && (
                  <button
                    type="button"
                    onClick={() => openAiDialog()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2.5 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>{t.dashboard.connectAiButton}</span>
                  </button>
                )}
              </div>

              <div className="mt-7 border-t border-border-subtle pt-5">
                <p className="sr-only">{t.dashboard.walkthroughHeading}</p>
                <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <li className="flex items-start gap-3 rounded-[6px] border border-border-subtle bg-canvas px-3.5 py-3">
                    <span className="font-mono text-xs font-semibold text-accent-text">
                      01
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        {t.dashboard.step1Title}
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {t.dashboard.step1Desc}
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-[6px] border border-border-subtle bg-canvas px-3.5 py-3">
                    <span className="font-mono text-xs font-semibold text-accent-text">
                      02
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        {t.dashboard.step2Title}
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {t.dashboard.step2Desc}
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-[6px] border border-border-subtle bg-canvas px-3.5 py-3">
                    <span className="font-mono text-xs font-semibold text-accent-text">
                      03
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        {t.dashboard.step3Title}
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {t.dashboard.step3Desc}
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <section
                aria-labelledby="ai-needs-heading"
                className="flex flex-col justify-between rounded-[8px] border border-border-subtle bg-surface p-5"
              >
                <div className="space-y-3.5">
                  <h2
                    id="ai-needs-heading"
                    className="flex items-center gap-2 text-sm font-semibold text-ink"
                  >
                    <KeyRound
                      className="h-4 w-4 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>{t.dashboard.aiNeedsTitle}</span>
                  </h2>

                  <div>
                    <div className="flex flex-wrap gap-1.5">
                      {['PDF', 'DOCX', 'PPTX', 'TXT', 'MD', 'JPG / PNG'].map(
                        (fmt) => (
                          <span
                            key={fmt}
                            className="rounded-[4px] border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-xs text-ink"
                          >
                            {fmt}
                          </span>
                        )
                      )}
                    </div>
                    <p className="mt-2 font-mono text-[11px] text-ink-muted">
                      {t.dashboard.aiFormatsValue}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3.5">
                  {aiConfig?.aiConfigured ? (
                    <div className="flex items-center gap-2 text-xs text-ink-secondary">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-correct"
                        aria-hidden="true"
                      />
                      <span>
                        {interpolate(t.dashboard.aiAccountReady, {
                          model: aiConfig.model,
                        })}
                      </span>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs text-ink-secondary">
                        {t.dashboard.aiAccountOptional}
                      </span>
                      <button
                        type="button"
                        onClick={() => openAiDialog()}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-[5px] border border-accent-border bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                      >
                        {t.dashboard.connectAiButton}
                      </button>
                    </>
                  )}
                </div>
              </section>

              <section
                aria-labelledby="sharing-model-heading"
                className="flex flex-col justify-between rounded-[8px] border border-border-subtle bg-surface p-5"
              >
                <div className="space-y-3">
                  <h2
                    id="sharing-model-heading"
                    className="flex items-center gap-2 text-sm font-semibold text-ink"
                  >
                    <Lock
                      className="h-4 w-4 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>{t.dashboard.sharingTitle}</span>
                  </h2>
                  <ul className="space-y-1.5 text-xs text-ink-secondary">
                    <li className="flex items-center gap-2">
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      <span>{t.dashboard.localBullet1}</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      <span>{t.dashboard.localBullet2}</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      <span>{t.dashboard.localBullet3}</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3.5 text-xs">
                  <Link
                    to="/privacy"
                    className="font-medium text-ink-secondary hover:text-ink hover:underline"
                  >
                    {t.footer.privacy}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(GITHUB_ISSUES_URL)}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-accent-text hover:underline"
                  >
                    <span>{t.feedback.triggerGeneral}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </section>
            </div>
          </div>
        ) : (
          <div className="mt-7 space-y-9">
            <section aria-labelledby="collections-heading">
              <div className="flex items-center justify-between">
                <h2
                  id="collections-heading"
                  className="text-base font-semibold text-ink"
                >
                  {t.dashboard.collectionsHeading} ({collections.length})
                </h2>
              </div>

              <div className="mt-3 divide-y divide-border-subtle rounded-[8px] border border-border-subtle bg-surface">
                {collections.map((col) => {
                  const colQuizzes = quizzes.filter(
                    (q) => q.collectionId === col.id
                  );
                  const latestQuiz = colQuizzes[0];
                  const totalWords = col.documents.reduce(
                    (s, d) => s + d.wordCount,
                    0
                  );
                  const readiness = computeCollectionReadiness(
                    col,
                    quizzes,
                    reviewCards
                  );
                  const predictedGrade =
                    locale === 'de'
                      ? readiness.predictedGradeDe
                      : readiness.predictedGradeEn;
                  const examLabel =
                    readiness.daysUntilExam === null
                      ? null
                      : readiness.daysUntilExam < 0
                        ? t.v2Review.examPassed
                        : readiness.daysUntilExam === 0
                          ? t.v2Review.examToday
                          : readiness.daysUntilExam === 1
                            ? t.v2Review.examTomorrow
                            : interpolate(t.v2Review.examInDays, {
                                days: readiness.daysUntilExam,
                              });

                  return (
                    <article
                      key={col.id}
                      className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-ink">
                            <Link
                              to={`/collection/${encodeURIComponent(col.id)}`}
                              className="transition-colors hover:text-accent-text hover:underline"
                            >
                              {col.title}
                            </Link>
                          </h3>
                          {col.isDemo && <SourceModeBadge generatedBy="demo" />}
                          {(readiness.readinessScore > 0 ||
                            colQuizzes.some((q) => q.status === 'completed')) && (
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-correct-border bg-correct-bg px-2 py-0.5 font-mono text-[11px] font-medium text-correct">
                              <span>{readiness.readinessScore}%</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {interpolate(t.v2Review.predictedGrade, {
                                  grade: predictedGrade,
                                })}
                              </span>
                            </span>
                          )}
                          {readiness.dueCardsCount > 0 && (
                            <Link
                              to={`/review?collectionId=${encodeURIComponent(col.id)}`}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-accent-border bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent-text hover:bg-accent-soft-hover"
                            >
                              <Layers className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {interpolate(t.v2Review.dueCardsPill, {
                                  count: readiness.dueCardsCount,
                                })}
                              </span>
                            </Link>
                          )}
                          {examLabel && (
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-partial-border bg-partial-bg px-2 py-0.5 font-mono text-[11px] font-medium text-partial">
                              <CalendarClock
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              <span>{examLabel}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-ink-muted">
                          {col.documents.length === 0 && col.studyPrompt ? (
                            <span className="inline-flex items-center gap-1 text-accent-text">
                              <PenLine className="h-3 w-3" aria-hidden="true" />
                              <span>{t.dashboard.topicPracticeBadge} ·</span>
                            </span>
                          ) : (
                            <>
                              <span>
                                {col.documents.length}{' '}
                                {col.documents.length === 1
                                  ? t.common.document
                                  : t.common.documents}{' '}
                                ·
                              </span>
                              <span>
                                {totalWords.toLocaleString()} {t.common.words} ·
                              </span>
                            </>
                          )}
                          <span>
                            {colQuizzes.length}{' '}
                            {colQuizzes.length === 1
                              ? t.common.quiz
                              : t.common.quizzes}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {col.documents.map((doc) => (
                            <span
                              key={doc.id}
                              className="inline-flex items-center gap-1 rounded-[4px] bg-subtle px-2 py-0.5 text-xs text-ink-secondary"
                            >
                              <FileText className="h-3 w-3" aria-hidden="true" />
                              <span className="max-w-[180px] truncate">
                                {doc.filename}
                              </span>
                            </span>
                          ))}
                          {col.documents.length === 0 && col.studyPrompt && (
                            <span className="inline-flex items-center gap-1 rounded-[4px] bg-subtle px-2 py-0.5 text-xs text-ink-secondary">
                              <PenLine className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="max-w-[260px] truncate">
                                {col.studyPrompt}
                              </span>
                            </span>
                          )}
                          {col.teacherNotes && (
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-accent-border/60 bg-accent-soft px-2 py-0.5 text-xs text-accent-text">
                              <GraduationCap
                                className="h-3 w-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{t.dashboard.teacherNotesBadge}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Link
                          to={`/collection/${encodeURIComponent(col.id)}`}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t.v2Review.studyHub}</span>
                        </Link>
                        {latestQuiz && (
                          <Link
                            to={
                              latestQuiz.status === 'completed'
                                ? `/quiz/${latestQuiz.id}/results`
                                : `/quiz/${latestQuiz.id}`
                            }
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
                          >
                            <span>
                              {latestQuiz.status === 'completed'
                                ? t.dashboard.reviewLatest
                                : t.dashboard.resumeQuiz}
                            </span>
                          </Link>
                        )}
                        <Link
                          to={`/new?collectionId=${encodeURIComponent(col.id)}`}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-accent-border bg-accent-soft px-3.5 py-1.5 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                        >
                          <span>{t.dashboard.startNewQuiz}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(col)}
                          title={t.dashboard.deleteCollectionAria}
                          aria-label={`${t.dashboard.deleteCollectionAria}: ${col.title}`}
                          className="inline-flex min-h-10 items-center justify-center rounded-[6px] border border-border-subtle bg-surface px-2.5 py-1.5 text-ink-muted transition-colors hover:border-incorrect-border hover:bg-incorrect-bg hover:text-incorrect"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {recentQuizzes.length > 0 && (
              <section aria-labelledby="recent-quizzes-heading">
                <h2
                  id="recent-quizzes-heading"
                  className="text-base font-semibold text-ink"
                >
                  {t.dashboard.recentQuizzesHeading}
                </h2>
                <div className="mt-3 overflow-hidden rounded-[8px] border border-border-subtle bg-surface">
                  <div className="divide-y divide-border-subtle">
                    {recentQuizzes.map((quiz) => {
                      const answered = Object.keys(quiz.results).length;
                      const scoreSum = Object.values(quiz.results).reduce(
                        (s, r) => s + r.score,
                        0
                      );
                      const pct =
                        quiz.questions.length > 0
                          ? Math.round(
                              (scoreSum / quiz.questions.length) * 100
                            )
                          : 0;

                      const missedCount =
                        quiz.status === 'completed'
                          ? getMissedQuestions(quiz).length
                          : 0;

                      return (
                        <div
                          key={quiz.id}
                          className="group flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={
                                  quiz.status === 'completed'
                                    ? `/quiz/${quiz.id}/results`
                                    : `/quiz/${quiz.id}`
                                }
                                className="font-medium text-ink hover:text-accent-text hover:underline"
                              >
                                {quiz.title}
                              </Link>
                              <SourceModeBadge
                                generatedBy={quiz.generatedBy}
                                model={quiz.model}
                              />
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-ink-muted">
                              {quiz.mode === 'exam'
                                ? t.dashboard.examMode
                                : t.dashboard.practiceMode}{' '}
                              · {quiz.questions.length} {t.common.questions} ·{' '}
                              {quiz.status === 'completed'
                                ? `${pct}% · ${formatDuration(quiz.elapsedSeconds)}`
                                : `${t.dashboard.inProgressLabel} (${answered}/${quiz.questions.length})`}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-3">
                            {missedCount > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleRetryQuizMistakes(quiz)}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-[5px] border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-subtle"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {interpolate(t.dashboard.retryMistakes, {
                                    count: missedCount,
                                  })}
                                </span>
                              </button>
                            )}

                            <Link
                              to={
                                quiz.status === 'completed'
                                  ? `/quiz/${quiz.id}/results`
                                  : `/quiz/${quiz.id}`
                              }
                              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 text-sm font-medium text-accent-text hover:underline"
                            >
                              <span>
                                {quiz.status === 'completed'
                                  ? t.dashboard.viewResults
                                  : t.dashboard.continueLabel}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>

                            <button
                              type="button"
                              onClick={() => setDeleteQuizTarget(quiz)}
                              title={t.v2Review.deleteTestAria}
                              aria-label={`${t.v2Review.deleteTestAria}: ${quiz.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-ink-muted opacity-0 transition-all hover:bg-incorrect-bg hover:text-incorrect focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.dashboard.deleteDialogTitle}
        description={
          deleteTarget
            ? interpolate(t.dashboard.deleteDialogDesc, {
                title: deleteTarget.title,
              })
            : ''
        }
        confirmLabel={t.dashboard.deleteDialogConfirm}
        cancelLabel={t.common.cancel}
        onConfirm={() => void handleDeleteCollection()}
        onCancel={() => setDeleteTarget(null)}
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

      <SiteFooter />
    </div>
  );
}
