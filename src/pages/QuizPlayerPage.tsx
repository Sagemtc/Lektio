import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  SkipForward,
} from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { FeedbackPanel } from '@/components/quiz/FeedbackPanel';
import { QuestionInput } from '@/components/quiz/QuestionInput';
import { SourceModeBadge } from '@/components/StatusBadge';
import { interpolate } from '@/lib/i18n';
import {
  gradeDeterministicQuestion,
  gradeShortAnswerDemoRubric,
} from '@/lib/quiz/grading';
import { findFallbackSourceExcerpt } from '@/lib/quiz/sources';
import type { LearningCollection } from '@/lib/schemas/document';
import type {
  Difficulty,
  GradingResult,
  QuizQuestion,
  QuizSession,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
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

function makeSkippedResult(): GradingResult {
  return {
    status: 'skipped',
    score: 0,
    feedback: '',
    evaluatedBy: 'deterministic',
  };
}

function hasProvidedAnswer(q: QuizQuestion, ans?: UserAnswer): boolean {
  if (!ans) return false;
  if (
    q.type === 'single_choice' ||
    q.type === 'multiple_select' ||
    q.type === 'true_false'
  ) {
    return (ans.selectedOptions?.length ?? 0) > 0;
  }
  if (q.type === 'short_answer') {
    return Boolean(ans.textAnswer?.trim());
  }
  if (q.type === 'fill_in_blank') {
    return (ans.blankAnswers ?? []).some((b) => b.trim().length > 0);
  }
  if (q.type === 'matching') {
    return q.matchingPairs.every((p) => Boolean(ans.matchedPairs?.[p.left]));
  }
  if (q.type === 'ordering') {
    return true;
  }
  return false;
}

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
  const [gradeError, setGradeError] = useState<string | null>(null);
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const isCompletingRef = useRef(false);

  useEffect(() => {
    isCompletingRef.current = false;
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

  useEffect(() => {
    if (!activeQuizId || quizStatus !== 'in_progress') return;
    const interval = setInterval(() => {
      if (isCompletingRef.current) return;
      setQuiz((prev) => {
        if (!prev || prev.status !== 'in_progress' || isCompletingRef.current) {
          return prev;
        }
        const next: QuizSession = {
          ...prev,
          elapsedSeconds: prev.elapsedSeconds + 5,
          updatedAt: new Date().toISOString(),
        };
        void storageRepo.saveQuiz(next);
        return next;
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [activeQuizId, quizStatus]);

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

      const nextResults = { ...prev.results };
      if (prev.mode === 'exam' && nextResults[q.id]?.status === 'skipped') {
        delete nextResults[q.id];
      }

      const updated: QuizSession = {
        ...prev,
        updatedAt: new Date().toISOString(),
        answers: {
          ...prev.answers,
          [q.id]: nextAnswer,
        },
        results: nextResults,
      };
      void storageRepo.saveQuiz(updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    if (!currentQuestion || currentQuestion.type !== 'single_choice') return;
    if (quiz?.mode === 'practice' && currentResult) return;

    const handler = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= currentQuestion.options.length) {
        updateAnswer({ selectedOptions: [currentQuestion.options[num - 1]] });
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentQuestion, currentResult, quiz?.mode, updateAnswer]);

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

  const handleFinishExam = async (sessionOverride?: QuizSession) => {
    const targetQuiz = sessionOverride ?? quiz;
    if (!targetQuiz) return;
    setGradeError(null);
    setIsFinishingExam(true);

    try {
      const nextResults: Record<string, GradingResult> = {
        ...targetQuiz.results,
      };
      const nextAnswers: Record<string, UserAnswer> = {
        ...targetQuiz.answers,
      };

      for (const q of targetQuiz.questions) {
        if (nextResults[q.id]?.status === 'skipped') {
          continue;
        }
        const ans =
          nextAnswers[q.id] ??
          (q.type === 'ordering'
            ? {
                orderedItems:
                  q.shuffledOrderingItems ??
                  deterministicShuffle(q.orderingItems, `${q.id}-order`),
              }
            : {});

        if (q.type !== 'ordering' && !hasProvidedAnswer(q, ans)) {
          nextResults[q.id] = makeSkippedResult();
          continue;
        }

        nextAnswers[q.id] = ans;
        nextResults[q.id] = await evaluateQuestion(q, ans, targetQuiz);
      }

      const now = new Date().toISOString();
      const completed: QuizSession = {
        ...targetQuiz,
        status: 'completed',
        completedAt: now,
        updatedAt: now,
        answers: nextAnswers,
        results: nextResults,
      };
      await completeAndOpenResults(completed);
    } catch (err) {
      isCompletingRef.current = false;
      setGradeError(
        err instanceof Error ? err.message : 'Failed to grade exam.'
      );
      setIsFinishingExam(false);
    }
  };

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
        {quiz.insufficientMaterialNote && quiz.currentIndex === 0 && (
          <div className="mb-6 flex items-start gap-2.5 rounded-[7px] border border-partial-border bg-partial-bg p-3.5 text-xs leading-relaxed text-ink-secondary">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-partial"
              aria-hidden="true"
            />
            <span>{quiz.insufficientMaterialNote}</span>
          </div>
        )}

        <article className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-8">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-3.5">
            <span
              className={cn(
                'inline-flex items-center rounded-[5px] border px-2 py-0.5 font-mono text-xs font-medium',
                DIFFICULTY_STYLES[currentQuestion.difficulty]
              )}
            >
              {t.quiz.difficulty[currentQuestion.difficulty]}
            </span>
            <span className="font-mono text-xs text-ink-muted">
              {formatDuration(quiz.elapsedSeconds)}
            </span>
          </div>

          <h1
            ref={questionHeadingRef}
            tabIndex={-1}
            className="mt-5 text-[1.25rem] font-semibold leading-snug text-ink outline-none sm:text-[1.45rem]"
          >
            {currentQuestion.question}
          </h1>

          <div className="mt-6">
            <QuestionInput
              question={currentQuestion}
              answer={currentAnswer}
              disabled={quiz.mode === 'practice' && Boolean(currentResult)}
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
                onClick={() => void handleCheckAnswer()}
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
                        <span>{t.quiz.gradingExam}</span>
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
            language={quiz.language}
            fallbackExcerpt={findFallbackSourceExcerpt(
              currentQuestion.source,
              collection
            )}
            isLastQuestion={isLast}
            onNext={() => void goToIndex(quiz.currentIndex + 1)}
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
