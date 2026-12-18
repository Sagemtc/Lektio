import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { useI18n } from '@/components/AppProviders';
import {
  formatCorrectAnswerSummary,
  formatUserAnswerSummary,
} from '@/components/quiz/FeedbackPanel';
import { SourceCitation } from '@/components/quiz/SourceCitation';
import { SiteFooter } from '@/components/SiteFooter';
import { ResultBadge, SourceModeBadge } from '@/components/StatusBadge';
import { createDemoQuizSession } from '@/lib/demo/sample-data';
import { interpolate } from '@/lib/i18n';
import { createRetryMistakesSession, getMissedQuestions } from '@/lib/quiz/retry';
import { findFallbackSourceExcerpt } from '@/lib/quiz/sources';
import type { LearningCollection } from '@/lib/schemas/document';
import type { QuizSession } from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import {
  GITHUB_ISSUES_URL,
  generateQuiz,
  getAiAccountStatus,
  openExternalUrl,
  type DesktopAiAccountStatus,
} from '@/lib/tauri/commands';
import { cn, formatDuration } from '@/lib/utils';

export default function QuizResultsPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { t } = useI18n();

  const [quiz, setQuiz] = useState<QuizSession | null>(null);
  const [collection, setCollection] = useState<LearningCollection | null>(null);
  const [aiConfig, setAiConfig] = useState<DesktopAiAccountStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'review' | 'correct'>('all');
  const [isGeneratingWeak, setIsGeneratingWeak] = useState(false);
  const [weakError, setWeakError] = useState<string | null>(null);

  useEffect(() => {
    if (!quizId) return;
    storageRepo
      .getQuiz(quizId)
      .then((found) => {
        setQuiz(found ?? null);
        if (found) {
          document.title = `${found.title} | Lektio`;
          void storageRepo
            .getCollection(found.collectionId)
            .then((col) => setCollection(col ?? null))
            .catch(() => setCollection(null));
        }
      })
      .finally(() => setLoading(false));

    getAiAccountStatus()
      .then((d) => setAiConfig(d))
      .catch(() => setAiConfig(null));
  }, [quizId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas p-8 text-sm text-ink-secondary">
        {t.results.loadingResults}
      </div>
    );
  }

  if (!quiz) {
    return (
      <main id="main-content" className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-ink">
          {t.results.notFoundTitle}
        </h1>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-10 items-center rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white"
        >
          {t.quiz.backToDashboard}
        </Link>
      </main>
    );
  }

  const total = quiz.questions.length;
  let scoreSum = 0;
  let correctCount = 0;
  let partialCount = 0;
  let incorrectCount = 0;

  const topicMap = new Map<string, { scoreSum: number; total: number }>();

  for (const q of quiz.questions) {
    const res = quiz.results[q.id];
    const score = res?.score ?? 0;
    scoreSum += score;
    if (res?.status === 'correct') correctCount++;
    else if (res?.status === 'partial') partialCount++;
    else incorrectCount++;

    const topic = q.topic || 'General';
    const prev = topicMap.get(topic) ?? { scoreSum: 0, total: 0 };
    prev.scoreSum += score;
    prev.total += 1;
    topicMap.set(topic, prev);
  }

  const percentage = total > 0 ? Math.round((scoreSum / total) * 100) : 0;
  const topicBreakdown = Array.from(topicMap.entries()).map(([topic, d]) => ({
    topic,
    accuracy: Math.round((d.scoreSum / d.total) * 100),
    total: d.total,
  }));
  const strongTopics = topicBreakdown.filter((item) => item.accuracy >= 75);
  const weakTopics = topicBreakdown.filter((item) => item.accuracy < 75);

  const missedQuestions = getMissedQuestions(quiz);

  const handleRetryIncorrect = async () => {
    const retryQuiz = createRetryMistakesSession(
      quiz,
      interpolate(t.results.retryQuizTitle, { title: quiz.collectionTitle })
    );
    if (!retryQuiz) return;
    await storageRepo.saveQuiz(retryQuiz);
    navigate(`/quiz/${retryQuiz.id}`);
  };

  const handleGenerateWeakTopicsQuiz = async () => {
    setWeakError(null);
    setIsGeneratingWeak(true);
    try {
      const col = await storageRepo.getCollection(quiz.collectionId);
      if (!col) {
        setWeakError(t.results.originalMissingError);
        setIsGeneratingWeak(false);
        return;
      }

      const focus =
        weakTopics.length > 0
          ? weakTopics.map((item) => item.topic)
          : quiz.focusTopics;
      const targetCount = Math.min(8, Math.max(5, missedQuestions.length + 2));
      const allTypes: QuizSession['questions'][number]['type'][] = [
        'single_choice',
        'multiple_select',
        'true_false',
        'short_answer',
        'fill_in_blank',
        'matching',
        'ordering',
      ];
      const langPref =
        quiz.language === 'de' ? 'de' : quiz.language === 'en' ? 'en' : 'auto';

      if (!aiConfig?.aiConfigured) {
        const demoQuiz = createDemoQuizSession({
          collection: col,
          mode: 'practice',
          difficulty: quiz.difficulty,
          questionCount: targetCount,
          questionTypes: allTypes,
          focusTopics: focus,
          language: langPref === 'auto' ? 'en' : langPref,
        });
        demoQuiz.title = interpolate(t.results.weakQuizTitle, {
          title: col.title,
        });
        await storageRepo.saveQuiz(demoQuiz);
        navigate(`/quiz/${demoQuiz.id}`);
        return;
      }

      const data = await generateQuiz({
        collectionTitle: col.title,
        documents: col.documents,
        selectedDocumentIds:
          quiz.sourceDocumentIds.length > 0
            ? quiz.sourceDocumentIds
            : col.documents.map((d) => d.id),
        studyPrompt: col.studyPrompt ?? quiz.studyPrompt,
        teacherNotes: col.teacherNotes ?? quiz.teacherNotes,
        questionCount: targetCount,
        difficulty: quiz.difficulty,
        questionTypes: allTypes,
        smartMix: true,
        focusTopics: focus,
        mode: 'practice',
        language: langPref,
        useDemoMode: false,
      });

      const now = new Date().toISOString();
      const newQuiz: QuizSession = {
        id: crypto.randomUUID(),
        collectionId: col.id,
        collectionTitle: col.title,
        title: interpolate(t.results.weakQuizTitle, { title: col.title }),
        createdAt: now,
        updatedAt: now,
        status: 'in_progress',
        mode: 'practice',
        language: data.language || quiz.language,
        difficulty: quiz.difficulty,
        generatedBy: data.generatedBy,
        model: data.model,
        insufficientMaterialNote: data.insufficientMaterialNote ?? null,
        sourceDocumentIds: quiz.sourceDocumentIds,
        studyPrompt: col.studyPrompt ?? quiz.studyPrompt,
        teacherNotes: col.teacherNotes ?? quiz.teacherNotes,
        focusTopics: focus,
        questions: data.questions,
        currentIndex: 0,
        answers: {},
        results: {},
        elapsedSeconds: 0,
      };
      await storageRepo.saveQuiz(newQuiz);
      navigate(`/quiz/${newQuiz.id}`);
    } catch (err) {
      setWeakError(
        err instanceof Error ? err.message : t.results.weakGenError
      );
      setIsGeneratingWeak(false);
    }
  };

  const visibleQuestions = quiz.questions.filter((q) => {
    const status = quiz.results[q.id]?.status;
    if (filter === 'review') return status !== 'correct';
    if (filter === 'correct') return status === 'correct';
    return true;
  });

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <AppHeader
        aiConfig={aiConfig}
        onAccountChange={(next) => setAiConfig(next)}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.quiz.backToDashboard}</span>
        </Link>

        <section className="mt-4 rounded-[8px] border border-border-subtle bg-surface p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                {t.results.sessionComplete}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-ink">
                {quiz.title}
              </h1>
            </div>
            <SourceModeBadge generatedBy={quiz.generatedBy} model={quiz.model} />
          </div>

          <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle border-y border-border-subtle py-4 sm:grid-cols-4">
            <div className="pr-4">
              <p className="text-xs text-ink-muted">{t.results.overallScore}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-accent-text">
                {percentage}%
              </p>
              <p className="font-mono text-xs text-ink-secondary">
                {Math.round(scoreSum * 10) / 10} / {total} {t.results.pts}
              </p>
            </div>
            <div className="px-4">
              <p className="text-xs text-ink-muted">{t.results.correct}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-correct">
                {correctCount}
              </p>
              <p className="text-xs text-ink-secondary">
                {partialCount > 0
                  ? interpolate(t.results.partialCountNote, {
                      count: partialCount,
                    })
                  : t.results.fullCredit}
              </p>
            </div>
            <div className="px-4">
              <p className="text-xs text-ink-muted">{t.results.incorrect}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-incorrect">
                {incorrectCount}
              </p>
              <p className="text-xs text-ink-secondary">
                {t.results.needsReview}
              </p>
            </div>
            <div className="pl-4">
              <p className="text-xs text-ink-muted">{t.results.timeSpent}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-ink">
                {formatDuration(quiz.elapsedSeconds)}
              </p>
              <p className="text-xs text-ink-secondary">
                {quiz.mode === 'exam'
                  ? t.dashboard.examMode
                  : t.dashboard.practiceMode}{' '}
                {t.results.modeSuffix}
              </p>
            </div>
          </div>

          {topicBreakdown.length > 0 && (
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-correct">
                  {t.results.strongTopics}
                </h2>
                {strongTopics.length > 0 ? (
                  <ul className="mt-2.5 space-y-2 text-sm">
                    {strongTopics.map((item) => (
                      <li
                        key={item.topic}
                        className="flex items-center justify-between gap-2 rounded-[5px] bg-correct-bg px-3 py-1.5"
                      >
                        <span className="font-medium text-ink">
                          {item.topic}
                        </span>
                        <span className="font-mono text-xs font-semibold text-correct">
                          {item.accuracy}%
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-muted">
                    {t.results.strongTopicsEmpty}
                  </p>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-incorrect">
                  {t.results.weakTopics}
                </h2>
                {weakTopics.length > 0 ? (
                  <ul className="mt-2.5 space-y-2 text-sm">
                    {weakTopics.map((item) => (
                      <li
                        key={item.topic}
                        className="flex items-center justify-between gap-2 rounded-[5px] bg-incorrect-bg px-3 py-1.5"
                      >
                        <span className="font-medium text-ink">
                          {item.topic}
                        </span>
                        <span className="font-mono text-xs font-semibold text-incorrect">
                          {item.accuracy}%
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-muted">
                    {t.results.weakTopicsEmpty}
                  </p>
                )}
              </div>
            </div>
          )}

          {weakError && (
            <div
              role="alert"
              className="mt-5 flex items-center gap-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3 text-sm text-incorrect"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{weakError}</span>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {missedQuestions.length > 0 && (
              <button
                type="button"
                onClick={handleRetryIncorrect}
                className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>
                  {interpolate(t.results.retryIncorrect, {
                    count: missedQuestions.length,
                  })}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={isGeneratingWeak}
              onClick={handleGenerateWeakTopicsQuiz}
              className="inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover disabled:opacity-50"
            >
              {isGeneratingWeak ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t.results.generatingTargeted}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {weakTopics.length > 0
                      ? t.results.generateWeakQuiz
                      : t.results.generateFollowUpQuiz}
                  </span>
                </>
              )}
            </button>

            <Link
              to={`/new?collectionId=${encodeURIComponent(quiz.collectionId)}`}
              className="inline-flex min-h-11 items-center rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
            >
              {t.results.configureNewQuiz}
            </Link>
          </div>
        </section>

        <section className="mt-8" aria-labelledby="review-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="review-heading"
              className="text-lg font-semibold text-ink"
            >
              {t.results.detailedReview}
            </h2>

            <div className="flex items-center gap-1 rounded-[6px] border border-border-subtle bg-surface p-1">
              {(
                [
                  ['all', interpolate(t.results.filterAll, { count: total })],
                  [
                    'review',
                    interpolate(t.results.filterReview, {
                      count: missedQuestions.length,
                    }),
                  ],
                  [
                    'correct',
                    interpolate(t.results.filterCorrect, {
                      count: correctCount,
                    }),
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={cn(
                    'rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors',
                    filter === key
                      ? 'bg-accent-solid text-white'
                      : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {visibleQuestions.map((q) => {
              const idx = quiz.questions.indexOf(q);
              const ans = quiz.answers[q.id] ?? {};
              const res = quiz.results[q.id];
              const status = res?.status ?? 'incorrect';

              return (
                <article
                  key={q.id}
                  className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-muted">
                      {interpolate(t.results.questionPrefix, { num: idx + 1 })}{' '}
                      — {q.topic}
                    </span>
                    <ResultBadge status={status} />
                  </div>

                  <h3 className="mt-2.5 text-base font-semibold text-ink">
                    {q.question}
                  </h3>

                  <div className="mt-3 space-y-2 rounded-[6px] border border-border-subtle bg-canvas p-3.5 text-sm">
                    <div className="flex items-start gap-2">
                      {status === 'correct' ? (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-correct"
                          aria-hidden="true"
                        />
                      ) : (
                        <X
                          className="mt-0.5 h-4 w-4 shrink-0 text-incorrect"
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <span className="font-medium text-ink-secondary">
                          {t.quiz.feedback.yourAnswer}{' '}
                        </span>
                        <span className="text-ink">
                          {formatUserAnswerSummary(q, ans, t.quiz.feedback)}
                        </span>
                      </div>
                    </div>

                    {status !== 'correct' && (
                      <div className="flex items-start gap-2">
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-correct"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="font-medium text-correct">
                            {t.quiz.feedback.correctAnswer}{' '}
                          </span>
                          <span className="text-ink">
                            {formatCorrectAnswerSummary(q)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-ink">
                    <span className="font-semibold">
                      {t.quiz.feedback.explanation}{' '}
                    </span>
                    {q.explanation}
                  </p>

                  {status !== 'correct' && q.misconceptionNote && (
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                      <span className="font-semibold text-ink">
                        {t.quiz.feedback.misconception}{' '}
                      </span>
                      {q.misconceptionNote}
                    </p>
                  )}

                  <SourceCitation
                    source={q.source}
                    fallbackExcerpt={findFallbackSourceExcerpt(
                      q.source,
                      collection
                    )}
                    className="mt-3 bg-canvas"
                  />

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void openExternalUrl(GITHUB_ISSUES_URL)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-accent-text hover:underline"
                    >
                      <span>{t.feedback.triggerQuestion}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {quiz.generatedBy === 'gemini' && (
          <p className="mt-6 text-xs text-ink-muted">{t.results.aiNote}</p>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
