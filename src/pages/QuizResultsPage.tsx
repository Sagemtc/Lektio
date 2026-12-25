import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  Check,
  Flag,
  Layers,
  Loader2,
  RotateCcw,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { useAiAccount, useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { SourceCitation } from '@/components/quiz/SourceCitation';
import { SiteFooter } from '@/components/SiteFooter';
import { ResultBadge, SourceModeBadge } from '@/components/StatusBadge';
import { createDemoQuizSession } from '@/lib/demo/sample-data';
import { interpolate } from '@/lib/i18n';
import {
  formatCorrectAnswerSummary,
  formatUserAnswerSummary,
} from '@/lib/quiz/formatting';
import { createRetryMistakesSession, getMissedQuestions } from '@/lib/quiz/retry';
import { findFallbackSourceExcerpt } from '@/lib/quiz/sources';
import type { LearningCollection } from '@/lib/schemas/document';
import type { ErrorTag, QuizSession } from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import { generateQuiz } from '@/lib/tauri/commands';
import { cn, formatDuration } from '@/lib/utils';

function scoreToGrade(score: number, locale: 'en' | 'de'): string {
  if (locale === 'de') {
    if (score >= 95) return '1.0';
    if (score >= 90) return '1.3';
    if (score >= 85) return '1.7';
    if (score >= 80) return '2.0';
    if (score >= 75) return '2.3';
    if (score >= 70) return '2.7';
    if (score >= 65) return '3.0';
    if (score >= 60) return '3.3';
    if (score >= 50) return '4.0';
    return '5.0';
  }
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 85) return 'A-';
  if (score >= 80) return 'B+';
  if (score >= 75) return 'B';
  if (score >= 70) return 'B-';
  if (score >= 65) return 'C+';
  if (score >= 60) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

export default function QuizResultsPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const { aiConfig } = useAiAccount();

  const [quiz, setQuiz] = useState<QuizSession | null>(null);
  const [collection, setCollection] = useState<LearningCollection | null>(null);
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
  }, [quizId]);

  if (loading) {
    return (
      <div className="min-h-full bg-canvas p-8 text-sm text-ink-secondary">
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
  let skippedCount = 0;
  let confidentMistakesCount = 0;
  let luckyGuessesCount = 0;
  const errorCounts: Record<ErrorTag, number> = {
    conceptual: 0,
    memory: 0,
    careless: 0,
  };

  const topicMap = new Map<string, { scoreSum: number; total: number }>();

  for (const q of quiz.questions) {
    const res = quiz.results[q.id];
    const ans = quiz.answers[q.id];
    const score = res?.score ?? 0;
    scoreSum += score;
    if (res?.status === 'correct') correctCount++;
    else if (res?.status === 'partial') partialCount++;
    else if (res?.status === 'skipped') skippedCount++;
    else incorrectCount++;

    if (ans?.confidence === 'certain' && res?.status !== 'correct') {
      confidentMistakesCount += 1;
    } else if (ans?.confidence === 'guess' && res?.status === 'correct') {
      luckyGuessesCount += 1;
    }
    if (ans?.errorTag && res?.status !== 'correct') {
      errorCounts[ans.errorTag] += 1;
    }

    const topic = q.topic || 'General';
    const prev = topicMap.get(topic) ?? { scoreSum: 0, total: 0 };
    prev.scoreSum += score;
    prev.total += 1;
    topicMap.set(topic, prev);
  }

  const percentage = total > 0 ? Math.round((scoreSum / total) * 100) : 0;
  const predictedGrade = scoreToGrade(percentage, locale);
  const totalTaggedErrors =
    errorCounts.conceptual + errorCounts.memory + errorCounts.careless;

  const handleToggleErrorTag = async (questionId: string, tag: ErrorTag) => {
    const existing = quiz.answers[questionId] ?? {};
    const nextTag = existing.errorTag === tag ? undefined : tag;
    const updated: QuizSession = {
      ...quiz,
      updatedAt: new Date().toISOString(),
      answers: {
        ...quiz.answers,
        [questionId]: {
          ...existing,
          errorTag: nextTag,
        },
      },
    };
    setQuiz(updated);
    await storageRepo.saveQuiz(updated);
  };

  const handleMarkAsCorrect = async (questionId: string) => {
    const existing = quiz.results[questionId];
    const updated: QuizSession = {
      ...quiz,
      updatedAt: new Date().toISOString(),
      results: {
        ...quiz.results,
        [questionId]: {
          ...(existing ?? {
            feedback: '',
            evaluatedBy: 'deterministic' as const,
          }),
          status: 'correct',
          score: 1,
          overriddenByUser: true,
        },
      },
    };
    setQuiz(updated);
    await storageRepo.saveQuiz(updated);
  };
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
    <div className="flex min-h-full flex-col bg-canvas">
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

        <section className="mt-4 rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                {t.results.sessionComplete}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-ink">
                {quiz.title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 font-mono text-xs font-semibold',
                  percentage >= 85
                    ? 'border-correct-border bg-correct-bg text-correct'
                    : percentage >= 65
                      ? 'border-partial-border bg-partial-bg text-partial'
                      : 'border-incorrect-border bg-incorrect-bg text-incorrect'
                )}
              >
                <span className="font-sans font-normal text-ink-secondary">
                  {t.v2Quiz.predictedGradeLabel}:
                </span>
                <span>{predictedGrade}</span>
              </span>
              <SourceModeBadge generatedBy={quiz.generatedBy} model={quiz.model} />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 divide-x divide-border-subtle border-y border-border-subtle py-4 sm:grid-cols-4">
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
              {partialCount > 0 && (
                <p className="text-xs text-ink-secondary">
                  {interpolate(t.results.partialCountNote, {
                    count: partialCount,
                  })}
                </p>
              )}
            </div>
            <div className="px-4">
              <p className="text-xs text-ink-muted">{t.results.incorrect}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-incorrect">
                {incorrectCount}
              </p>
              {skippedCount > 0 && (
                <p className="text-xs text-ink-secondary">
                  {interpolate(t.results.skippedCountNote, {
                    count: skippedCount,
                  })}
                </p>
              )}
            </div>
            <div className="pl-4">
              <p className="text-xs text-ink-muted">{t.results.timeSpent}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-ink">
                {formatDuration(quiz.elapsedSeconds)}
              </p>
              <p className="text-xs text-ink-secondary">
                {quiz.mode === 'exam'
                  ? t.dashboard.examMode
                  : t.dashboard.practiceMode}
              </p>
            </div>
          </div>

          {(confidentMistakesCount > 0 || luckyGuessesCount > 0) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[6px] border border-border-subtle bg-canvas px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-ink">
                {t.v2Quiz.calibrationTitle}:
              </span>
              {confidentMistakesCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-[4px] border border-incorrect-border bg-incorrect-bg px-2 py-0.5 font-medium text-incorrect">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {confidentMistakesCount} {t.v2Quiz.confidentMistakesLabel}
                  </span>
                </span>
              )}
              {luckyGuessesCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-[4px] border border-partial-border bg-partial-bg px-2 py-0.5 font-medium text-partial">
                  <span>
                    {luckyGuessesCount} {t.v2Quiz.luckyGuessesLabel}
                  </span>
                </span>
              )}
            </div>
          )}

          {totalTaggedErrors > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[6px] border border-border-subtle bg-canvas px-3.5 py-2 text-xs">
              <span className="font-semibold text-ink">
                {t.v2Quiz.errorPatternTitle}:
              </span>
              {errorCounts.conceptual > 0 && (
                <span className="font-mono text-ink-secondary">
                  {t.v2Quiz.errorConceptual}: <strong>{errorCounts.conceptual}</strong>
                </span>
              )}
              {errorCounts.memory > 0 && (
                <span className="font-mono text-ink-secondary">
                  {t.v2Quiz.errorMemory}: <strong>{errorCounts.memory}</strong>
                </span>
              )}
              {errorCounts.careless > 0 && (
                <span className="font-mono text-ink-secondary">
                  {t.v2Quiz.errorCareless}: <strong>{errorCounts.careless}</strong>
                </span>
              )}
            </div>
          )}

          {topicBreakdown.length > 0 && (
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-correct">
                  {t.results.strongTopics}
                </h2>
                {strongTopics.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-sm">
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
                  <p className="mt-2 text-xs text-ink-muted">
                    {t.results.strongTopicsEmpty}
                  </p>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-incorrect">
                  {t.results.weakTopics}
                </h2>
                {weakTopics.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-sm">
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
                  <p className="mt-2 text-xs text-ink-muted">
                    {t.results.weakTopicsEmpty}
                  </p>
                )}
              </div>
            </div>
          )}

          {weakError && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3 text-sm text-incorrect"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{weakError}</span>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2.5">
            {missedQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => void handleRetryIncorrect()}
                className="inline-flex min-h-10 items-center gap-2 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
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
              onClick={() => void handleGenerateWeakTopicsQuiz()}
              className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover disabled:opacity-50"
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
              to={`/collection/${encodeURIComponent(quiz.collectionId)}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
            >
              <BookOpenCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>{t.v2Quiz.openStudyHub}</span>
            </Link>

            <Link
              to="/review"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
            >
              <Layers className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>{t.v2Quiz.reviewDueCards}</span>
            </Link>

            <Link
              to={`/new?collectionId=${encodeURIComponent(quiz.collectionId)}`}
              className="inline-flex min-h-10 items-center rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
            >
              {t.results.configureNewQuiz}
            </Link>

            <Link
              to="/"
              className="inline-flex min-h-10 items-center rounded-[6px] border border-border-subtle bg-canvas px-4 py-2 text-sm font-medium text-ink-secondary hover:border-border-strong hover:text-ink"
            >
              {t.quiz.backToDashboard}
            </Link>
          </div>
        </section>

        <section className="mt-7" aria-labelledby="review-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="review-heading"
              className="text-base font-semibold text-ink"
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

          <div className="mt-3.5 space-y-3">
            {visibleQuestions.map((q) => {
              const idx = quiz.questions.indexOf(q);
              const ans = quiz.answers[q.id] ?? {};
              const res = quiz.results[q.id];
              const status = res?.status ?? 'incorrect';
              const isSkipped = status === 'skipped';

              return (
                <article
                  key={q.id}
                  className="rounded-[8px] border border-border-subtle bg-surface p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-ink-muted">
                        {interpolate(t.results.questionPrefix, { num: idx + 1 })}
                        {q.topic ? ` · ${q.topic}` : ''}
                      </span>
                      {ans.flagged && (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-partial-border bg-partial-bg px-1.5 py-0.5 text-[10px] font-medium text-partial">
                          <Flag className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                          <span>{t.v2Quiz.flaggedBadge}</span>
                        </span>
                      )}
                      {ans.confidence === 'certain' && status !== 'correct' && (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-incorrect-border bg-incorrect-bg px-1.5 py-0.5 text-[10px] font-medium text-incorrect">
                          <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{t.v2Quiz.confidenceCertain}</span>
                        </span>
                      )}
                      {res?.overriddenByUser && (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-correct-border bg-correct-bg px-1.5 py-0.5 font-mono text-[10px] font-medium text-correct">
                          {t.v2Quiz.markedAsCorrectBadge}
                        </span>
                      )}
                    </div>
                    <ResultBadge status={status} />
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-ink sm:text-base">
                    <RichText text={q.question} inline />
                  </h3>

                  <div className="mt-3 space-y-1.5 rounded-[6px] border border-border-subtle bg-canvas p-3 text-sm">
                    <div className="flex items-start gap-2">
                      {status === 'correct' ? (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-correct"
                          aria-hidden="true"
                        />
                      ) : isSkipped ? (
                        <SkipForward
                          className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                      ) : (
                        <X
                          className="mt-0.5 h-4 w-4 shrink-0 text-incorrect"
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        {isSkipped ? (
                          <span className="text-ink-secondary">
                            {t.quiz.feedback.skipped}
                          </span>
                        ) : (
                          <>
                            <span className="font-medium text-ink-secondary">
                              {t.quiz.feedback.yourAnswer}{' '}
                            </span>
                            <span className="text-ink">
                              {formatUserAnswerSummary(q, ans, t.quiz.feedback)}
                            </span>
                          </>
                        )}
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

                  <div className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                    <span className="font-semibold text-ink">
                      {t.quiz.feedback.explanation}{' '}
                    </span>
                    <RichText text={q.explanation} inline />
                  </div>

                  {status !== 'correct' && q.misconceptionNote && (
                    <div className="mt-1 text-xs leading-relaxed text-ink-muted">
                      <span className="font-semibold text-ink-secondary">
                        {t.quiz.feedback.misconception}{' '}
                      </span>
                      <RichText text={q.misconceptionNote} inline />
                    </div>
                  )}

                  {status !== 'correct' && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
                      <span className="mr-1 text-[11px] font-medium text-ink-muted">
                        {t.v2Quiz.errorTagLabel}
                      </span>
                      {(
                        [
                          ['conceptual', t.v2Quiz.errorConceptual],
                          ['memory', t.v2Quiz.errorMemory],
                          ['careless', t.v2Quiz.errorCareless],
                        ] as const
                      ).map(([tag, label]) => {
                        const active = ans.errorTag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={active}
                            onClick={() => void handleToggleErrorTag(q.id, tag)}
                            className={cn(
                              'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                              active
                                ? 'border-accent-solid bg-accent-solid text-white'
                                : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                      {(q.type === 'fill_in_blank' ||
                        q.type === 'short_answer') &&
                        (status === 'incorrect' || status === 'partial') && (
                          <button
                            type="button"
                            onClick={() => void handleMarkAsCorrect(q.id)}
                            className="ml-auto inline-flex items-center gap-1 rounded-full border border-correct-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-correct transition-colors hover:bg-correct-bg"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>{t.v2Quiz.markAsCorrect}</span>
                          </button>
                        )}
                    </div>
                  )}

                  <SourceCitation
                    source={q.source}
                    fallbackExcerpt={findFallbackSourceExcerpt(
                      q.source,
                      collection
                    )}
                    compact
                    className="mt-2.5 bg-canvas"
                  />
                </article>
              );
            })}
          </div>
        </section>

        {quiz.generatedBy === 'gemini' && (
          <p className="mt-5 text-xs text-ink-muted">{t.results.aiNote}</p>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
