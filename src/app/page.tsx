'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Lock,
  MessageSquarePlus,
  PenLine,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import type { AiAccountConfig } from '@/components/AiAccountDialog';
import { useFeedbackDialog, useI18n } from '@/components/AppProviders';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SiteFooter } from '@/components/SiteFooter';
import { SourceModeBadge } from '@/components/StatusBadge';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import { interpolate } from '@/lib/i18n';
import { createRetryMistakesSession, getMissedQuestions } from '@/lib/quiz/retry';
import type { LearningCollection } from '@/lib/schemas/document';
import type { QuizSession } from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/indexeddb';
import type { DashboardStats } from '@/lib/storage/repository';
import { formatDuration } from '@/lib/utils';

export default function DashboardPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { openFeedback } = useFeedbackDialog();
  const [collections, setCollections] = useState<LearningCollection[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSession[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [aiConfig, setAiConfig] = useState<AiAccountConfig | null>(null);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<LearningCollection | null>(
    null
  );

  const loadData = async () => {
    try {
      const [cols, qzs, st] = await Promise.all([
        storageRepo.listCollections(),
        storageRepo.listQuizzes(),
        storageRepo.getDashboardStats(),
      ]);
      setCollections(cols);
      setQuizzes(qzs);
      setStats(st);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.title = t.dashboard.pageTitle;
  }, [t.dashboard.pageTitle]);

  useEffect(() => {
    void loadData();
    const authParam = new URLSearchParams(window.location.search).get('auth');
    fetch('/api/config')
      .then((r) => r.json())
      .then((data) => {
        setAiConfig(data);
        if (authParam === 'not_owner') {
          setAccountNotice(
            'That Google account is not listed as the server owner. Connect your own Google AI Studio Gemini key below to generate quizzes on your own quota.'
          );
          setAccountDialogOpen(true);
        } else if (authParam === 'oauth_failed') {
          setAccountNotice(
            'Google sign-in could not be completed. Please try again.'
          );
          setAccountDialogOpen(true);
        }
      })
      .catch(() => setAiConfig(null));
  }, []);

  const handleLoadDemo = async () => {
    const demoCollection = createDemoCollection();
    const demoQuiz = createDemoQuizSession({ collection: demoCollection });
    await storageRepo.saveCollection(demoCollection);
    await storageRepo.saveQuiz(demoQuiz);
    router.push(`/quiz/${demoQuiz.id}`);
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
    router.push(`/quiz/${retryQuiz.id}`);
  };

  const inProgressQuiz = quizzes.find((q) => q.status === 'in_progress');
  const recentQuizzes = quizzes.slice(0, 6);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <AppHeader
        aiConfig={aiConfig}
        onAccountChange={(next) => setAiConfig(next)}
        externalDialogOpen={accountDialogOpen}
        externalDialogNotice={accountNotice}
        onExternalDialogClose={() => {
          setAccountDialogOpen(false);
          setAccountNotice(null);
        }}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {loading && <h1 className="visually-hidden">{t.dashboard.heading}</h1>}
        {!loading && collections.length > 0 && (
          <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end">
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
                href={`/quiz/${inProgressQuiz.id}`}
                className="inline-flex min-h-11 items-center gap-2 self-start rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover sm:self-auto"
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
            <div className="mt-6 flex flex-col justify-between gap-4 rounded-[8px] border border-partial-border bg-partial-bg p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <FlaskConical
                className="mt-0.5 h-5 w-5 shrink-0 text-partial"
                aria-hidden="true"
              />
              <div className="text-sm text-ink">
                <p className="font-semibold text-partial">
                  {aiConfig.serverRequiresLogin
                    ? t.dashboard.connectBannerTitleLocked
                    : t.dashboard.connectBannerTitleUnlocked}
                </p>
                <p className="mt-0.5 text-ink-secondary">
                  {t.dashboard.connectBannerDesc}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAccountDialogOpen(true)}
                className="min-h-10 rounded-[6px] bg-accent-solid px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
              >
                {t.dashboard.connectAiButton}
              </button>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="min-h-10 rounded-[6px] border border-partial-border bg-surface px-3.5 py-2 text-sm font-medium text-partial transition-colors hover:bg-subtle"
              >
                {t.dashboard.tryDemoButton}
              </button>
            </div>
          </div>
        )}

        {/* Inline typographic summary strip */}
        {stats && (stats.completedQuizzes > 0 || stats.inProgressQuizzes > 0) && (
          <section
            aria-label={t.dashboard.statsAria}
            className="mt-6 grid grid-cols-1 divide-y divide-border-subtle rounded-[8px] border border-border-subtle bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          >
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t.dashboard.completedQuizzes}
              </p>
              <p className="mt-1 font-mono text-2xl font-medium text-ink">
                {stats.completedQuizzes}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {stats.totalQuestionsAnswered} {t.dashboard.questionsAnswered}
              </p>
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t.dashboard.overallAccuracy}
              </p>
              <p className="mt-1 font-mono text-2xl font-medium text-ink">
                {stats.completedQuizzes > 0 ? `${stats.overallAccuracy}%` : '—'}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {t.dashboard.acrossCompleted}
              </p>
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                {t.dashboard.needsPractice}
              </p>
              {stats.weakTopics.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {stats.weakTopics.slice(0, 3).map((tItem) => (
                    <span
                      key={tItem.topic}
                      className="rounded-[4px] border border-incorrect-border bg-incorrect-bg px-2 py-0.5 text-xs font-medium text-incorrect"
                    >
                      {tItem.topic} ({tItem.accuracy}%)
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-sm text-ink-secondary">
                  {stats.completedQuizzes > 0
                    ? t.dashboard.noWeakTopics
                    : t.dashboard.completeQuizHint}
                </p>
              )}
            </div>
          </section>
        )}

        {loading ? (
          <div className="mt-10 space-y-3" aria-busy="true">
            <div className="h-24 animate-pulse rounded-[8px] border border-border-subtle bg-surface" />
            <div className="h-24 animate-pulse rounded-[8px] border border-border-subtle bg-surface" />
          </div>
        ) : collections.length === 0 ? (
          <div className="space-y-6">
            {/* Hero First-Step Prompt + 3-Step Walkthrough */}
            <section className="rounded-[8px] border border-border-subtle bg-surface p-6 sm:p-8">
              <p className="font-mono text-xs uppercase tracking-wider text-accent-text">
                {t.dashboard.emptyEyebrow}
              </p>
              <h1 className="mt-1.5 max-w-2xl text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t.dashboard.emptyTitle}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
                {t.dashboard.emptyDesc}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link
                  href="/new"
                  className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t.dashboard.emptyUploadCta}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
                >
                  <FlaskConical
                    className="h-4 w-4 text-partial"
                    aria-hidden="true"
                  />
                  <span>{t.dashboard.loadSampleCta}</span>
                </button>
              </div>

              {/* 3-Step Quick Walkthrough */}
              <div className="mt-7 border-t border-border-subtle pt-6">
                <h2 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                  {t.dashboard.walkthroughHeading}
                </h2>
                <ol className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <li className="rounded-[6px] border border-border-subtle bg-canvas p-4">
                    <span className="font-mono text-xs font-semibold text-accent-text">
                      01
                    </span>
                    <h3 className="mt-1 text-sm font-semibold text-ink">
                      {t.dashboard.step1Title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {t.dashboard.step1Desc}
                    </p>
                  </li>
                  <li className="rounded-[6px] border border-border-subtle bg-canvas p-4">
                    <span className="font-mono text-xs font-semibold text-accent-text">
                      02
                    </span>
                    <h3 className="mt-1 text-sm font-semibold text-ink">
                      {t.dashboard.step2Title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {t.dashboard.step2Desc}
                    </p>
                  </li>
                  <li className="rounded-[6px] border border-border-subtle bg-canvas p-4">
                    <span className="font-mono text-xs font-semibold text-accent-text">
                      03
                    </span>
                    <h3 className="mt-1 text-sm font-semibold text-ink">
                      {t.dashboard.step3Title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {t.dashboard.step3Desc}
                    </p>
                  </li>
                </ol>
              </div>
            </section>

            {/* Two-Column Practical Info Grid: What AI Needs + Privacy/Sharing & Sample */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <section
                aria-labelledby="ai-needs-heading"
                className="flex flex-col justify-between rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
              >
                <div className="space-y-4">
                  <h2
                    id="ai-needs-heading"
                    className="flex items-center gap-2 text-base font-semibold text-ink"
                  >
                    <KeyRound
                      className="h-4 w-4 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>{t.dashboard.aiNeedsTitle}</span>
                  </h2>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                      {t.dashboard.aiFormatsLabel}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {['PDF', 'DOCX', 'PPTX', 'TXT', 'Markdown', 'JPG / PNG'].map(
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
                    <p className="mt-2 text-xs text-ink-secondary">
                      {t.dashboard.aiFormatsValue}
                    </p>
                  </div>

                  <div className="border-t border-border-subtle pt-3.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                      {t.dashboard.aiAccountLabel}
                    </p>
                    {aiConfig?.aiConfigured ? (
                      <div className="mt-1.5 flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-correct"
                          aria-hidden="true"
                        />
                        <span>
                          {interpolate(t.dashboard.aiAccountReady, {
                            model: aiConfig.model,
                          })}
                        </span>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                        {aiConfig?.serverRequiresLogin
                          ? t.dashboard.aiAccountRequired
                          : t.dashboard.aiAccountOptional}
                      </p>
                    )}
                  </div>
                </div>

                {aiConfig && !aiConfig.aiConfigured && (
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => setAccountDialogOpen(true)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-3.5 py-2 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.dashboard.connectAiButton}</span>
                    </button>
                  </div>
                )}
              </section>

              <section
                aria-labelledby="sharing-model-heading"
                className="flex flex-col justify-between rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
              >
                <div className="space-y-4">
                  <h2
                    id="sharing-model-heading"
                    className="flex items-center gap-2 text-base font-semibold text-ink"
                  >
                    <Lock
                      className="h-4 w-4 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>{t.dashboard.sharingTitle}</span>
                  </h2>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {t.dashboard.sharingBody}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {t.dashboard.sharingExportHint}
                  </p>

                  <div className="rounded-[6px] border border-border-subtle bg-canvas p-3.5">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-partial">
                      {t.dashboard.sampleCardLabel}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {t.dashboard.sampleCardTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {t.dashboard.sampleCardMeta}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3.5 text-xs text-ink-secondary">
                  <span>{t.dashboard.feedbackPrompt}</span>
                  <button
                    type="button"
                    onClick={() =>
                      openFeedback({ initialCategory: 'improvement' })
                    }
                    className="inline-flex items-center gap-1.5 font-medium text-accent-text hover:underline"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.feedback.triggerGeneral}</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-10">
            {/* Collections List */}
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

                  return (
                    <article
                      key={col.id}
                      className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-ink">
                            {col.title}
                          </h3>
                          {col.isDemo && <SourceModeBadge generatedBy="demo" />}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-ink-muted">
                          {col.documents.length === 0 && col.studyPrompt ? (
                            <span className="inline-flex items-center gap-1 text-accent-text">
                              <PenLine className="h-3 w-3" aria-hidden="true" />
                              <span>{t.dashboard.topicPracticeBadge},</span>
                            </span>
                          ) : (
                            <>
                              <span>
                                {col.documents.length}{' '}
                                {col.documents.length === 1
                                  ? t.common.document
                                  : t.common.documents},
                              </span>
                              <span>
                                {totalWords.toLocaleString()} {t.common.words},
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
                        {latestQuiz && (
                          <Link
                            href={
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
                          href={`/new?collectionId=${encodeURIComponent(col.id)}`}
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

            {/* Recent Quizzes */}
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
                          className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={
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
                                : t.dashboard.practiceMode}
                              , {quiz.questions.length} {t.common.questions},{' '}
                              {quiz.status === 'completed'
                                ? `${t.dashboard.scoreLabel} ${pct}%, ${formatDuration(quiz.elapsedSeconds)}`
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
                              href={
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
        onConfirm={handleDeleteCollection}
        onCancel={() => setDeleteTarget(null)}
      />

      <SiteFooter />
    </div>
  );
}
