import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Info,
  LayoutGrid,
  Lightbulb,
  Loader2,
  NotebookPen,
  SkipForward,
} from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { FeedbackPanel } from '@/components/quiz/FeedbackPanel';
import { QuestionInput } from '@/components/quiz/QuestionInput';
import { RichText } from '@/components/RichText';
import { SourceModeBadge } from '@/components/StatusBadge';
import { interpolate } from '@/lib/i18n';
import {
  gradeExamIncrementally,
  hasProvidedAnswer,
  makeSkippedResult,
} from '@/lib/quiz/exam-grading';
import {
  gradeDeterministicQuestion,
  gradeShortAnswerDemoRubric,
} from '@/lib/quiz/grading';
import { findFallbackSourceExcerpt } from '@/lib/quiz/sources';
import type { LearningCollection } from '@/lib/schemas/document';
import type {
  ConfidenceLevel,
  Difficulty,
  GradingResult,
  QuizQuestion,
  QuizSession,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import { createReviewCardsFromQuiz } from '@/lib/study/fsrs';
import {
  GITHUB_ISSUES_URL,
  gradeShortAnswer,
  openExternalUrl,
} from '@/lib/tauri/commands';
import { cn, deterministicShuffle, formatDuration } from '@/lib/utils';

const DIFFICULTY_STYLES: Record<Difficulty, string> = {
  easy: 'border-correct-border bg-correct-bg text-correct',
  medium: 'border-partial-border bg-partial-bg text-partial',
  hard: 'border-incorrect-border bg-incorrect-bg text-incorrect',
};

export default function QuizPlayerPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { t } = useI18n();

  const [quiz, setQuiz] = useState<QuizSession | null>(null);
  const [collection, setCollection] = useState<LearningCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [isChecking, setIsChecking] = useState(false);
  const [isFinishingExam, setIsFinishingExam] = useState(false);
  const [examGradingProgress, setExamGradingProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [scratchpadNotes, setScratchpadNotes] = useState<Record<string, string>>({});
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [hintsOpenForQuestionId, setHintsOpenForQuestionId] = useState<string | null>(null);
  const [expiredQuizId, setExpiredQuizId] = useState<string | null>(null);
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const isCompletingRef = useRef(false);
  const autoFinishedRef = useRef(false);
  const finishExamRef = useRef<(sessionOverride?: QuizSession) => Promise<void>>(
    async () => undefined
  );

  useEffect(() => {
    isCompletingRef.current = false;
    autoFinishedRef.current = false;
    if (!quizId) return;
    storageRepo
      .getQuiz(quizId)
      .then((found) => {
        if (!found) {
          setNotFound(true);
          return;
        }
        setQuiz(found);
        document.title = `${found.title} | Lektio`;
        void storageRepo
          .getCollection(found.collectionId)
          .then((col) => setCollection(col ?? null))
          .catch(() => setCollection(null));
      })
      .finally(() => setLoading(false));
  }, [quizId]);

  const activeQuizId = quiz?.id;
  const quizStatus = quiz?.status;
  const hasTimeLimit = Boolean(
    quiz?.mode === 'exam' && quiz.timeLimitSeconds && quiz.timeLimitSeconds > 0
  );

  useEffect(() => {
    if (!activeQuizId || quizStatus !== 'in_progress') return;
    let tickCount = 0;
    const intervalMs = hasTimeLimit ? 1000 : 5000;
    const stepSeconds = hasTimeLimit ? 1 : 5;

    const interval = setInterval(() => {
      if (isCompletingRef.current) return;
      tickCount += 1;
      const shouldPersist = !hasTimeLimit || tickCount % 5 === 0;
      setQuiz((prev) => {
        if (!prev || prev.status !== 'in_progress' || isCompletingRef.current) {
          return prev;
        }
        const next: QuizSession = {
          ...prev,
          elapsedSeconds: prev.elapsedSeconds + stepSeconds,
          updatedAt: new Date().toISOString(),
        };
        if (shouldPersist) {
          void storageRepo.saveQuiz(next);
        }
        if (
          next.mode === 'exam' &&
          next.timeLimitSeconds &&
          next.timeLimitSeconds > 0 &&
          next.elapsedSeconds >= next.timeLimitSeconds &&
          !autoFinishedRef.current
        ) {
          autoFinishedRef.current = true;
          setExpiredQuizId(next.id);
          void finishExamRef.current(next);
        }
        return next;
      });
    }, intervalMs);
    return () => clearInterval(interval);
  }, [activeQuizId, quizStatus, hasTimeLimit]);

  const currentQuestion = quiz ? quiz.questions[quiz.currentIndex] : undefined;
  const currentAnswer: UserAnswer =
    (currentQuestion && quiz?.answers[currentQuestion.id]) ||
    (currentQuestion?.type === 'ordering'
      ? {
          orderedItems:
            currentQuestion.shuffledOrderingItems ??
            deterministicShuffle(
              currentQuestion.orderingItems,
              `${currentQuestion.id}-order`
            ),
        }
      : {});
  const currentResult = currentQuestion
    ? quiz?.results[currentQuestion.id]
    : undefined;

  const updateAnswer = useCallback((nextAnswer: UserAnswer) => {
    setQuiz((prev) => {
      if (!prev) return prev;
      const q = prev.questions[prev.currentIndex];
      if (!q) return prev;

      const existing = prev.answers[q.id];
      const merged: UserAnswer = {
        ...existing,
        ...nextAnswer,
      };

      const nextResults = { ...prev.results };
      if (prev.mode === 'exam' && nextResults[q.id]) {
        delete nextResults[q.id];
      }

      const updated: QuizSession = {
        ...prev,
        updatedAt: new Date().toISOString(),
        answers: {
          ...prev.answers,
          [q.id]: merged,
        },
        results: nextResults,
      };
      void storageRepo.saveQuiz(updated);
      return updated;
    });
  }, []);

  const updateAnswerMeta = useCallback((patch: Partial<UserAnswer>) => {
    setQuiz((prev) => {
      if (!prev) return prev;
      const q = prev.questions[prev.currentIndex];
      if (!q) return prev;

      const existing = prev.answers[q.id] ?? {};
      const updated: QuizSession = {
        ...prev,
        updatedAt: new Date().toISOString(),
        answers: {
          ...prev.answers,
          [q.id]: {
            ...existing,
            ...patch,
          },
        },
      };
      void storageRepo.saveQuiz(updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    if (!currentQuestion) return;

    const handler = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();

      // Confidence calibration shortcuts (G / U / C)
      if (!(quiz?.mode === 'practice' && currentResult)) {
        if (lower === 'g') {
          e.preventDefault();
          updateAnswerMeta({ confidence: 'guess' });
          return;
        }
        if (lower === 'u') {
          e.preventDefault();
          updateAnswerMeta({ confidence: 'unsure' });
          return;
        }
        if (lower === 'c') {
          e.preventDefault();
          updateAnswerMeta({ confidence: 'certain' });
          return;
        }
      }

      // Flag toggle (F) in Exam mode
      if (quiz?.mode === 'exam' && lower === 'f') {
        e.preventDefault();
        const isFlagged = Boolean(quiz.answers[currentQuestion.id]?.flagged);
        updateAnswerMeta({ flagged: !isFlagged });
        return;
      }

      // ArrowLeft / ArrowRight navigation in Exam mode
      if (quiz?.mode === 'exam' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        if (isFinishingExam) return;
        const nextIdx =
          e.key === 'ArrowLeft' ? quiz.currentIndex - 1 : quiz.currentIndex + 1;
        if (nextIdx >= 0 && nextIdx < quiz.questions.length) {
          e.preventDefault();
          const updated: QuizSession = {
            ...quiz,
            currentIndex: nextIdx,
            updatedAt: new Date().toISOString(),
          };
          setQuiz(updated);
          setGradeError(null);
          void storageRepo.saveQuiz(updated);
          questionHeadingRef.current?.focus();
        }
        return;
      }

      // Number keys for single choice
      if (
        currentQuestion.type === 'single_choice' &&
        !(quiz?.mode === 'practice' && currentResult)
      ) {
        const num = Number(e.key);
        if (num >= 1 && num <= currentQuestion.options.length) {
          updateAnswer({ selectedOptions: [currentQuestion.options[num - 1]] });
        }
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    currentQuestion,
    currentResult,
    isFinishingExam,
    quiz,
    updateAnswer,
    updateAnswerMeta,
  ]);

  const evaluateQuestion = async (
    q: QuizQuestion,
    ans: UserAnswer,
    session: QuizSession
  ): Promise<GradingResult> => {
    if (q.type !== 'short_answer') {
      return gradeDeterministicQuestion(q, ans, session.language);
    }

    if (session.generatedBy === 'demo') {
      return gradeShortAnswerDemoRubric(
        q,
        ans.textAnswer ?? '',
        session.language
      );
    }

    const res = await gradeShortAnswer({
      question: q,
      studentAnswer: ans.textAnswer ?? '',
      language: session.language,
      useDemoMode: false,
    });
    return res.result;
  };

  const completeAndOpenResults = async (completed: QuizSession) => {
    isCompletingRef.current = true;
    setQuiz(completed);
    await storageRepo.saveQuiz(completed);
    try {
      const existingCards = await storageRepo.listReviewCardsByCollection(
        completed.collectionId
      );
      const reviewCards = createReviewCardsFromQuiz(completed, existingCards);
      if (reviewCards.length > 0) {
        await storageRepo.saveReviewCardsBatch(reviewCards);
      }
    } catch {
      // Non-fatal: keep results flow smooth even if review card capture fails
    }
    navigate(`/quiz/${completed.id}/results`);
  };

  const handleCheckAnswer = async () => {
    if (!quiz || !currentQuestion) return;
    setGradeError(null);
    setIsChecking(true);

    try {
      const result = await evaluateQuestion(
        currentQuestion,
        currentAnswer,
        quiz
      );
      const updated: QuizSession = {
        ...quiz,
        updatedAt: new Date().toISOString(),
        answers: {
          ...quiz.answers,
          [currentQuestion.id]: currentAnswer,
        },
        results: {
          ...quiz.results,
          [currentQuestion.id]: result,
        },
      };
      setQuiz(updated);
      await storageRepo.saveQuiz(updated);
    } catch (err) {
      setGradeError(
        err instanceof Error
          ? err.message
          : 'Could not evaluate answer. Please retry.'
      );
    } finally {
      setIsChecking(false);
    }
  };

  const goToIndex = async (nextIndex: number) => {
    if (!quiz) return;
    if (nextIndex >= quiz.questions.length) {
      const now = new Date().toISOString();
      const completed: QuizSession = {
        ...quiz,
        status: 'completed',
        completedAt: now,
        updatedAt: now,
      };
      await completeAndOpenResults(completed);
      return;
    }

    const updated: QuizSession = {
      ...quiz,
      currentIndex: Math.max(0, nextIndex),
      updatedAt: new Date().toISOString(),
    };
    setQuiz(updated);
    setGradeError(null);
    await storageRepo.saveQuiz(updated);
    questionHeadingRef.current?.focus();
  };

  const handleMarkCurrentAsCorrect = async () => {
    if (!quiz || !currentQuestion || !currentResult) return;
    const updated: QuizSession = {
      ...quiz,
      updatedAt: new Date().toISOString(),
      results: {
        ...quiz.results,
        [currentQuestion.id]: {
          ...currentResult,
          status: 'correct',
          score: 1,
          overriddenByUser: true,
        },
      },
    };
    setQuiz(updated);
    await storageRepo.saveQuiz(updated);
  };

  const handleFinishExam = async (sessionOverride?: QuizSession) => {
    const targetQuiz = sessionOverride ?? quiz;
    if (!targetQuiz) return;
    setGradeError(null);
    setIsFinishingExam(true);
    setExamGradingProgress({
      done: Object.keys(targetQuiz.results).length,
      total: targetQuiz.questions.length,
    });

    try {
      const completed = await gradeExamIncrementally(
        targetQuiz,
        evaluateQuestion,
        async (updated, progress) => {
          setQuiz(updated);
          setExamGradingProgress(progress);
          await storageRepo.saveQuiz(updated);
        }
      );
      setExamGradingProgress(null);
      await completeAndOpenResults(completed);
    } catch (err) {
      isCompletingRef.current = false;
      setExamGradingProgress(null);
      setGradeError(
        err instanceof Error ? err.message : 'Failed to grade exam.'
      );
      setIsFinishingExam(false);
    }
  };

  useEffect(() => {
    finishExamRef.current = handleFinishExam;
  });

  const handleSkipQuestion = async () => {
    if (!quiz || !currentQuestion) return;
    setGradeError(null);

    const nextAnswers = { ...quiz.answers };
    delete nextAnswers[currentQuestion.id];

    const nextResults: Record<string, GradingResult> = {
      ...quiz.results,
      [currentQuestion.id]: makeSkippedResult(),
    };

    const now = new Date().toISOString();
    const isLastQuestion = quiz.currentIndex >= quiz.questions.length - 1;

    if (quiz.mode === 'exam') {
      const updated: QuizSession = {
        ...quiz,
        updatedAt: now,
        currentIndex: isLastQuestion ? quiz.currentIndex : quiz.currentIndex + 1,
        answers: nextAnswers,
        results: nextResults,
      };
      if (isLastQuestion) {
        await handleFinishExam(updated);
        return;
      }
      setQuiz(updated);
      await storageRepo.saveQuiz(updated);
      questionHeadingRef.current?.focus();
      return;
    }

    if (isLastQuestion) {
      const completed: QuizSession = {
        ...quiz,
        status: 'completed',
        completedAt: now,
        updatedAt: now,
        answers: nextAnswers,
        results: nextResults,
      };
      await completeAndOpenResults(completed);
      return;
    }

    const updated: QuizSession = {
      ...quiz,
      currentIndex: quiz.currentIndex + 1,
      updatedAt: now,
      answers: nextAnswers,
      results: nextResults,
    };
    setQuiz(updated);
    await storageRepo.saveQuiz(updated);
    questionHeadingRef.current?.focus();
  };

  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center bg-canvas text-sm text-ink-secondary">
        {t.quiz.loadingSession}
      </div>
    );
  }

  if (notFound || !quiz || !currentQuestion) {
    return (
      <main
        id="main-content"
        className="mx-auto max-w-xl px-4 py-16 text-center"
      >
        <h1 className="text-xl font-semibold text-ink">
          {t.quiz.notFoundTitle}
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {t.quiz.notFoundDesc}
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-10 items-center rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white"
        >
          {t.quiz.backToDashboard}
        </Link>
      </main>
    );
  }

  const total = quiz.questions.length;
  const isLast = quiz.currentIndex === total - 1;
  const answeredCount =
    quiz.mode === 'practice'
      ? Object.keys(quiz.results).length
      : quiz.questions.filter((q) => hasProvidedAnswer(q, quiz.answers[q.id]))
          .length;
  const canSubmitCurrent = hasProvidedAnswer(currentQuestion, currentAnswer);
  const questionHints = currentQuestion.hints ?? [];
  const hintsUsed = Math.min(currentAnswer.hintsUsed ?? 0, questionHints.length);
  const hintsOpen = hintsOpenForQuestionId === currentQuestion.id;
  const timeExpired = expiredQuizId === quiz.id;
  const remainingSeconds =
    quiz.mode === 'exam' && quiz.timeLimitSeconds && quiz.timeLimitSeconds > 0
      ? Math.max(0, quiz.timeLimitSeconds - quiz.elapsedSeconds)
      : null;
  const timerUrgent = remainingSeconds !== null && remainingSeconds < 60;
  const timerWarning =
    remainingSeconds !== null &&
    quiz.timeLimitSeconds &&
    !timerUrgent &&
    remainingSeconds < quiz.timeLimitSeconds * 0.2;
  const isFlagged = Boolean(currentAnswer.flagged);

  const handleRevealNextHint = () => {
    setHintsOpenForQuestionId(currentQuestion.id);
    if (hintsUsed < questionHints.length) {
      updateAnswerMeta({ hintsUsed: hintsUsed + 1 });
    }
  };

  const confidenceOptions: Array<{ value: ConfidenceLevel; label: string; key: string }> = [
    { value: 'guess', label: t.v2Quiz.confidenceGuess, key: 'G' },
    { value: 'unsure', label: t.v2Quiz.confidenceUnsure, key: 'U' },
    { value: 'certain', label: t.v2Quiz.confidenceCertain, key: 'C' },
  ];

  return (
    <div className="min-h-full bg-canvas">
      <header className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[5px] px-2 py-1 text-sm font-medium text-ink-secondary hover:bg-canvas hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t.quiz.exit}</span>
            </Link>
            <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" />
            <span className="hidden truncate text-sm font-medium text-ink sm:inline">
              {quiz.collectionTitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <SourceModeBadge
              generatedBy={quiz.generatedBy}
              model={quiz.model}
              className="hidden sm:inline-flex"
            />
            <span className="rounded-[4px] bg-subtle px-2 py-0.5 font-mono text-xs text-ink-secondary">
              {quiz.mode === 'exam'
                ? t.dashboard.examMode
                : t.dashboard.practiceMode}
            </span>
            {remainingSeconds !== null && (
              <span
                aria-label={t.v2Quiz.timeRemaining}
                className={cn(
                  'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-mono text-xs font-medium',
                  timerUrgent
                    ? 'border-incorrect-border bg-incorrect-bg text-incorrect'
                    : timerWarning
                      ? 'border-partial-border bg-partial-bg text-partial'
                      : 'border-border-subtle bg-canvas text-ink-secondary'
                )}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatDuration(remainingSeconds)}</span>
              </span>
            )}
            <span className="font-mono text-sm font-medium text-ink">
              {String(quiz.currentIndex + 1).padStart(2, '0')} /{' '}
              {String(total).padStart(2, '0')}
            </span>
          </div>
        </div>

        <div className="mx-auto max-w-4xl px-4 pb-2.5 sm:px-6">
          <progress
            className="lektio-progress"
            value={quiz.currentIndex + 1}
            max={total}
            aria-label={interpolate(t.quiz.questionCounterAria, {
              current: quiz.currentIndex + 1,
              total,
            })}
          />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-[680px] px-4 py-8 sm:px-6 sm:py-10"
      >
        {timeExpired && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2.5 rounded-[7px] border border-incorrect-border bg-incorrect-bg p-3.5 text-xs font-medium text-incorrect"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>{t.v2Quiz.timeUpAutoSubmit}</span>
          </div>
        )}

        {quiz.insufficientMaterialNote && quiz.currentIndex === 0 && (
          <div className="mb-6 flex items-start gap-2.5 rounded-[7px] border border-partial-border bg-partial-bg p-3.5 text-xs leading-relaxed text-ink-secondary">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-partial"
              aria-hidden="true"
            />
            <span>{quiz.insufficientMaterialNote}</span>
          </div>
        )}

        {quiz.contextTruncated &&
          quiz.includedWords !== undefined &&
          quiz.totalWords !== undefined &&
          quiz.currentIndex === 0 && (
            <div className="mb-6 flex items-start gap-2.5 rounded-[7px] border border-partial-border bg-partial-bg p-3.5 text-xs leading-relaxed text-ink-secondary">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-partial"
                aria-hidden="true"
              />
              <span>
                {interpolate(t.v2Quiz.partialCoverageBanner, {
                  included: quiz.includedWords.toLocaleString(),
                  total: quiz.totalWords.toLocaleString(),
                })}
              </span>
            </div>
          )}

        <article className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3.5">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center rounded-[5px] border px-2 py-0.5 font-mono text-xs font-medium',
                  DIFFICULTY_STYLES[currentQuestion.difficulty]
                )}
              >
                {t.quiz.difficulty[currentQuestion.difficulty]}
              </span>
              {currentQuestion.topic && (
                <span className="hidden rounded-[5px] bg-canvas px-2 py-0.5 text-xs text-ink-secondary sm:inline-flex">
                  {currentQuestion.topic}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {quiz.mode === 'exam' && (
                <button
                  type="button"
                  onClick={() => updateAnswerMeta({ flagged: !isFlagged })}
                  aria-pressed={isFlagged}
                  title={`${isFlagged ? t.v2Quiz.unflagQuestion : t.v2Quiz.flagQuestion} (${t.v2Quiz.flagShortcutHint})`}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-[5px] border px-2 py-1 text-xs font-medium transition-colors',
                    isFlagged
                      ? 'border-partial-border bg-partial-bg text-partial'
                      : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                  )}
                >
                  <Flag className={cn('h-3.5 w-3.5', isFlagged && 'fill-current')} aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {isFlagged ? t.v2Quiz.unflagQuestion : t.v2Quiz.flagQuestion}
                  </span>
                  <kbd className="hidden rounded bg-surface px-1 font-mono text-[10px] text-ink-muted sm:inline">
                    {t.v2Quiz.flagShortcutHint}
                  </kbd>
                </button>
              )}
              <span className="font-mono text-xs text-ink-muted">
                {remainingSeconds !== null
                  ? formatDuration(remainingSeconds)
                  : formatDuration(quiz.elapsedSeconds)}
              </span>
            </div>
          </div>

          <h1
            ref={questionHeadingRef}
            tabIndex={-1}
            className="mt-5 text-[1.25rem] font-semibold leading-snug text-ink outline-none sm:text-[1.45rem]"
          >
            <RichText text={currentQuestion.question} inline />
          </h1>

          <div className="mt-6">
            <QuestionInput
              question={currentQuestion}
              answer={currentAnswer}
              disabled={quiz.mode === 'practice' && Boolean(currentResult)}
              revealResult={quiz.mode === 'practice' ? currentResult : undefined}
              onChange={updateAnswer}
              onSubmitShortcut={() => {
                if (
                  quiz.mode === 'practice' &&
                  !currentResult &&
                  canSubmitCurrent
                ) {
                  void handleCheckAnswer();
                }
              }}
            />
          </div>

          {/* Study Aids: Confidence, Hints (Practice), Scratchpad, Navigator (Exam) */}
          <div className="mt-5 space-y-3 border-t border-border-subtle pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-ink-muted">
                  {t.v2Quiz.confidenceLabel}:
                </span>
                {confidenceOptions.map((opt) => {
                  const active = currentAnswer.confidence === opt.value;
                  const disabledConfidence =
                    quiz.mode === 'practice' && Boolean(currentResult);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabledConfidence}
                      aria-pressed={active}
                      onClick={() =>
                        updateAnswerMeta({
                          confidence: active ? undefined : opt.value,
                        })
                      }
                      className={cn(
                        'inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60',
                        active
                          ? opt.value === 'certain'
                            ? 'border-accent-solid bg-accent-soft text-accent-text'
                            : opt.value === 'guess'
                              ? 'border-partial-border bg-partial-bg text-partial'
                              : 'border-border-strong bg-subtle text-ink'
                          : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                      )}
                    >
                      <span>{opt.label}</span>
                      <kbd className="hidden rounded bg-surface/80 px-1 font-mono text-[10px] text-ink-muted sm:inline">
                        {opt.key}
                      </kbd>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {quiz.mode === 'practice' && questionHints.length > 0 && !currentResult && (
                  <button
                    type="button"
                    onClick={handleRevealNextHint}
                    className="inline-flex items-center gap-1 rounded-[5px] border border-partial-border bg-partial-bg px-2.5 py-1 text-xs font-medium text-partial transition-colors hover:opacity-90"
                  >
                    <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {interpolate(t.v2Quiz.hintButton, {
                        used: hintsUsed,
                        total: questionHints.length,
                      })}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setScratchpadOpen((prev) => !prev)}
                  aria-expanded={scratchpadOpen}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1 text-xs font-medium transition-colors',
                    scratchpadOpen || (scratchpadNotes[currentQuestion.id]?.trim().length ?? 0) > 0
                      ? 'border-accent-border bg-accent-soft text-accent-text'
                      : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                  )}
                >
                  <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.v2Quiz.scratchpadToggle}</span>
                </button>

                {quiz.mode === 'exam' && (
                  <button
                    type="button"
                    onClick={() => setNavigatorOpen((prev) => !prev)}
                    aria-expanded={navigatorOpen}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1 text-xs font-medium transition-colors',
                      navigatorOpen
                        ? 'border-accent-border bg-accent-soft text-accent-text'
                        : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.v2Quiz.navigatorToggle}</span>
                  </button>
                )}
              </div>
            </div>

            {quiz.mode === 'practice' && hintsOpen && hintsUsed > 0 && (
              <div className="space-y-2 rounded-[6px] border border-partial-border bg-partial-bg/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-partial">
                    {t.v2Quiz.hintsHeader}
                  </span>
                  {hintsUsed < questionHints.length ? (
                    <button
                      type="button"
                      onClick={handleRevealNextHint}
                      className="text-xs font-medium text-accent-text hover:underline"
                    >
                      {interpolate(t.v2Quiz.hintButton, {
                        used: hintsUsed,
                        total: questionHints.length,
                      })}
                    </button>
                  ) : (
                    <span className="text-[11px] text-ink-muted">
                      {t.v2Quiz.allHintsShown}
                    </span>
                  )}
                </div>
                <ol className="space-y-1.5 text-xs text-ink">
                  {questionHints.slice(0, hintsUsed).map((hint, idx) => (
                    <li key={idx} className="rounded bg-surface px-2.5 py-1.5">
                      <span className="mr-1.5 font-mono font-semibold text-partial">
                        {interpolate(t.v2Quiz.hintLabel, { num: idx + 1 })}:
                      </span>
                      <RichText text={hint} inline />
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {scratchpadOpen && (
              <div className="rounded-[6px] border border-border-subtle bg-canvas p-3">
                <textarea
                  rows={3}
                  value={scratchpadNotes[currentQuestion.id] ?? ''}
                  onChange={(e) =>
                    setScratchpadNotes((prev) => ({
                      ...prev,
                      [currentQuestion.id]: e.target.value,
                    }))
                  }
                  placeholder={t.v2Quiz.scratchpadPlaceholder}
                  className="w-full resize-y rounded-[5px] border border-border-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted"
                />
                <p className="mt-1 text-[11px] text-ink-muted">
                  {t.v2Quiz.scratchpadHint}
                </p>
              </div>
            )}

            {quiz.mode === 'exam' && navigatorOpen && (
              <div className="rounded-[6px] border border-border-subtle bg-canvas p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span className="font-semibold text-ink">
                    {t.v2Quiz.navigatorTitle}
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span>● {t.v2Quiz.navAnswered}</span>
                    <span className="text-partial">⚑ {t.v2Quiz.navFlagged}</span>
                    <span>○ {t.v2Quiz.navUnanswered}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quiz.questions.map((q, idx) => {
                    const isCurrent = idx === quiz.currentIndex;
                    const qAns = quiz.answers[q.id];
                    const answered = hasProvidedAnswer(q, qAns);
                    const qFlagged = Boolean(qAns?.flagged);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => void goToIndex(idx)}
                        className={cn(
                          'relative flex h-8 w-8 items-center justify-center rounded-[5px] border font-mono text-xs font-medium transition-colors',
                          isCurrent
                            ? 'border-accent-solid bg-accent-solid text-white'
                            : qFlagged
                              ? 'border-partial-border bg-partial-bg text-partial'
                              : answered
                                ? 'border-accent-border bg-accent-soft text-accent-text'
                                : 'border-border-subtle bg-surface text-ink-secondary hover:border-border-strong'
                        )}
                        aria-label={`${idx + 1} ${isCurrent ? t.v2Quiz.navCurrent : qFlagged ? t.v2Quiz.navFlagged : answered ? t.v2Quiz.navAnswered : t.v2Quiz.navUnanswered}`}
                      >
                        {idx + 1}
                        {qFlagged && !isCurrent && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-partial"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {gradeError && (
            <div
              role="alert"
              className="mt-4 flex items-center justify-between gap-3 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3.5 text-sm text-incorrect"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{gradeError}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void (quiz.mode === 'exam'
                    ? handleFinishExam()
                    : handleCheckAnswer())
                }
                className="rounded-[5px] border border-incorrect bg-surface px-2.5 py-1 text-xs font-semibold"
              >
                {t.common.retry}
              </button>
            </div>
          )}

          {quiz.mode === 'practice' ? (
            !currentResult && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5">
                <span className="font-mono text-xs text-ink-muted">
                  {interpolate(t.quiz.checkedCount, {
                    done: answeredCount,
                    total,
                  })}
                </span>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => void handleSkipQuestion()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    <span>{t.quiz.skip}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canSubmitCurrent || isChecking}
                    onClick={() => void handleCheckAnswer()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {isChecking ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>{t.quiz.evaluating}</span>
                      </>
                    ) : (
                      <span>{t.quiz.checkAnswer}</span>
                    )}
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5">
              <button
                type="button"
                disabled={quiz.currentIndex === 0 || isFinishingExam}
                onClick={() => void goToIndex(quiz.currentIndex - 1)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{t.quiz.previous}</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={isFinishingExam}
                  onClick={() => void handleSkipQuestion()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink disabled:opacity-40"
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                  <span>{t.quiz.skip}</span>
                </button>

                {isLast ? (
                  <button
                    type="button"
                    disabled={isFinishingExam}
                    onClick={() => void handleFinishExam()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-solid-hover disabled:opacity-50"
                  >
                    {isFinishingExam ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>
                          {examGradingProgress
                            ? interpolate(t.v2Quiz.gradingProgress, {
                                done: examGradingProgress.done,
                                total: examGradingProgress.total,
                              })
                            : t.quiz.gradingExam}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.quiz.finishExam}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void goToIndex(quiz.currentIndex + 1)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white hover:bg-accent-solid-hover"
                  >
                    <span>{t.quiz.next}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}
        </article>

        {quiz.mode === 'practice' && currentResult && (
          <FeedbackPanel
            question={currentQuestion}
            userAnswer={currentAnswer}
            result={currentResult}
            collectionId={quiz.collectionId}
            generatedBy={quiz.generatedBy}
            language={quiz.language}
            fallbackExcerpt={findFallbackSourceExcerpt(
              currentQuestion.source,
              collection
            )}
            isLastQuestion={isLast}
            onNext={() => void goToIndex(quiz.currentIndex + 1)}
            onMarkAsCorrect={() => void handleMarkCurrentAsCorrect()}
          />
        )}

        <div className="mt-5 flex flex-col items-center justify-between gap-2 text-xs text-ink-muted sm:flex-row">
          <span>
            {quiz.generatedBy === 'gemini' ? t.quiz.aiDisclosureNote : ''}
          </span>
          <button
            type="button"
            onClick={() => void openExternalUrl(GITHUB_ISSUES_URL)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-ink-secondary transition-colors hover:text-accent-text hover:underline"
          >
            <span>{t.feedback.triggerQuestion}</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </main>
    </div>
  );
}
