import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Circle,
  Loader2,
  Minus,
  SkipForward,
  X,
} from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { SocraticTutorPanel } from '@/components/quiz/SocraticTutorPanel';
import { SourceCitation } from '@/components/quiz/SourceCitation';
import { interpolate } from '@/lib/i18n';
import {
  formatCorrectAnswerSummary,
  formatUserAnswerSummary,
} from '@/lib/quiz/formatting';
import type {
  GradingResult,
  QuizQuestion,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import { createNewReviewCard } from '@/lib/study/fsrs';
import { cn } from '@/lib/utils';

interface FeedbackPanelProps {
  question: QuizQuestion;
  userAnswer: UserAnswer;
  result: GradingResult;
  collectionId?: string;
  generatedBy?: 'gemini' | 'demo';
  language?: string;
  fallbackExcerpt?: string | null;
  isLastQuestion: boolean;
  onNext: () => void;
  onMarkAsCorrect?: () => void;
}

export function FeedbackPanel({
  question,
  userAnswer,
  result,
  collectionId,
  generatedBy,
  language,
  fallbackExcerpt,
  isLastQuestion,
  onNext,
  onMarkAsCorrect,
}: FeedbackPanelProps) {
  const { locale, t } = useI18n();
  const isCorrect = result.status === 'correct';
  const isPartial = result.status === 'partial';
  const isSkipped = result.status === 'skipped';
  const isConfidentMistake = userAnswer.confidence === 'certain' && !isCorrect;

  const [savedCardState, setSavedCardState] = useState<{
    questionId: string;
    cardId: string | null;
    error: string | null;
  }>({ questionId: question.id, cardId: null, error: null });
  const [isSavingCard, setIsSavingCard] = useState(false);

  const savedCardId =
    savedCardState.questionId === question.id ? savedCardState.cardId : null;
  const saveCardError =
    savedCardState.questionId === question.id ? savedCardState.error : null;

  useEffect(() => {
    if (!collectionId) return;
    let cancelled = false;
    void storageRepo
      .listReviewCardsByCollection(collectionId)
      .then((cards) => {
        if (cancelled) return;
        const match = cards.find((c) => c.sourceQuestionId === question.id);
        setSavedCardState({
          questionId: question.id,
          cardId: match?.id ?? null,
          error: null,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [collectionId, question.id]);

  const handleToggleReviewCard = async () => {
    if (!collectionId || isSavingCard) return;
    setIsSavingCard(true);
    try {
      if (savedCardId) {
        await storageRepo.deleteReviewCard(savedCardId);
        setSavedCardState({
          questionId: question.id,
          cardId: null,
          error: null,
        });
      } else {
        const answerSummary = formatCorrectAnswerSummary(question);
        const backParts = [
          answerSummary ? `**${answerSummary}**` : '',
          question.explanation.trim(),
          question.misconceptionNote.trim()
            ? `> ${question.misconceptionNote.trim()}`
            : '',
        ].filter(Boolean);
        const card = createNewReviewCard({
          collectionId,
          topic: question.topic || 'General',
          front: question.question,
          back: backParts.join('\n\n'),
          source: question.source,
          sourceQuestionId: question.id,
        });
        await storageRepo.saveReviewCard(card);
        setSavedCardState({
          questionId: question.id,
          cardId: card.id,
          error: null,
        });
      }
    } catch {
      setSavedCardState({
        questionId: question.id,
        cardId: savedCardId,
        error: t.v2Quiz.saveToDeckError,
      });
    } finally {
      setIsSavingCard(false);
    }
  };

  const statusHeadline = isCorrect
    ? t.quiz.feedback.correct
    : isPartial
      ? interpolate(t.quiz.feedback.partial, {
          pct: Math.round(result.score * 100),
        })
      : isSkipped
        ? t.quiz.feedback.skipped
        : t.quiz.feedback.incorrect;

  return (
    <section
      aria-live="polite"
      className={cn(
        'feedback-reveal mt-6 rounded-[8px] border p-5 sm:p-6',
        isCorrect && 'border-correct-border bg-correct-bg',
        isPartial && 'border-partial-border bg-partial-bg',
        isSkipped && 'border-border-strong bg-subtle',
        !isCorrect && !isPartial && !isSkipped && 'border-incorrect-border bg-incorrect-bg'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-full text-white',
              isCorrect && 'bg-correct',
              isPartial && 'bg-partial',
              isSkipped && 'bg-ink-muted',
              !isCorrect && !isPartial && !isSkipped && 'bg-incorrect'
            )}
          >
            {isCorrect ? (
              <Check className="h-4 w-4 stroke-[2.5]" />
            ) : isPartial ? (
              <Minus className="h-4 w-4 stroke-[2.5]" />
            ) : isSkipped ? (
              <SkipForward className="h-4 w-4 stroke-[2]" />
            ) : (
              <X className="h-4 w-4 stroke-[2.5]" />
            )}
          </span>
          <h2
            className={cn(
              'text-base font-semibold',
              isCorrect && 'text-correct',
              isPartial && 'text-partial',
              isSkipped && 'text-ink-secondary',
              !isCorrect && !isPartial && !isSkipped && 'text-incorrect'
            )}
          >
            {statusHeadline}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {result.overriddenByUser && (
            <span className="rounded-[4px] border border-correct-border bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-correct">
              {t.v2Quiz.markedAsCorrectBadge}
            </span>
          )}
          {result.evaluatedBy === 'demo_rubric' && (
            <span className="rounded-[4px] border border-partial-border bg-surface px-2 py-0.5 font-mono text-[11px] text-partial">
              {t.quiz.feedback.demoRubric}
            </span>
          )}
        </div>
      </div>

      {isConfidentMistake && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-[7px] border border-incorrect-border bg-surface px-3.5 py-2.5 text-xs text-incorrect"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t.v2Quiz.confidentMistakeTitle}</p>
            <p className="mt-0.5 text-ink-secondary">
              {t.v2Quiz.confidentMistakeDesc}
            </p>
          </div>
        </div>
      )}

      {result.feedback.trim().length > 0 && (
        <div className="mt-2.5 text-sm leading-relaxed text-ink">
          <RichText text={result.feedback} />
        </div>
      )}

      {!isCorrect && (
        <div className="mt-4 space-y-2 rounded-[6px] border border-border-subtle bg-surface p-3.5 text-sm">
          {!isSkipped && (
            <div className="flex items-start gap-2 text-incorrect">
              <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-medium">{t.quiz.feedback.yourAnswer} </span>
                <span className="text-ink">
                  <RichText
                    text={formatUserAnswerSummary(
                      question,
                      userAnswer,
                      t.quiz.feedback
                    )}
                    inline
                  />
                </span>
              </div>
            </div>
          )}
          <div className="flex items-start gap-2 text-correct">
            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <span className="font-medium">
                {t.quiz.feedback.correctAnswer}{' '}
              </span>
              <span className="text-ink">
                <RichText text={formatCorrectAnswerSummary(question)} inline />
              </span>
            </div>
          </div>
        </div>
      )}

      {result.criteriaResults && result.criteriaResults.length > 0 && (
        <div className="mt-4 rounded-[6px] border border-border-subtle bg-surface p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {t.quiz.feedback.gradingCriteria}
          </p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {result.criteriaResults.map((c, idx) => (
              <li key={idx} className="flex items-start gap-2">
                {c.met ? (
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-correct"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <span
                    className={
                      c.met ? 'font-medium text-ink' : 'text-ink-secondary'
                    }
                  >
                    {c.concept}
                  </span>
                  {c.note && (
                    <span className="block text-xs text-ink-muted">
                      {c.note}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 space-y-2 border-t border-border-subtle pt-3.5 text-sm text-ink">
        <div className="leading-relaxed">
          <span className="font-semibold">{t.quiz.feedback.explanation} </span>
          <RichText text={question.explanation} inline />
        </div>

        {!isCorrect && (result.misconception || question.misconceptionNote) && (
          <div className="leading-relaxed text-ink-secondary">
            <span className="font-semibold text-ink">
              {t.quiz.feedback.misconception}{' '}
            </span>
            <RichText
              text={result.misconception || question.misconceptionNote}
              inline
            />
          </div>
        )}
      </div>

      <SourceCitation
        source={question.source}
        fallbackExcerpt={fallbackExcerpt}
        className="mt-4"
      />

      <SocraticTutorPanel
        question={question}
        userAnswer={userAnswer}
        language={language || locale}
        generatedBy={generatedBy}
        sourceExcerpt={fallbackExcerpt}
      />

      {saveCardError && (
        <p className="mt-3 text-xs text-incorrect">{saveCardError}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {collectionId && (
            <button
              type="button"
              disabled={isSavingCard}
              onClick={() => void handleToggleReviewCard()}
              className={cn(
                'inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-50',
                savedCardId
                  ? 'border-correct-border bg-surface text-correct hover:bg-canvas'
                  : 'border-border-strong bg-surface text-ink-secondary hover:bg-canvas hover:text-ink'
              )}
            >
              {isSavingCard ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{t.v2Quiz.savingToDeck}</span>
                </>
              ) : savedCardId ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.v2Quiz.savedToDeck}</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.v2Quiz.saveToDeck}</span>
                </>
              )}
            </button>
          )}
          {onMarkAsCorrect &&
            (question.type === 'fill_in_blank' ||
              question.type === 'short_answer') &&
            (result.status === 'incorrect' || result.status === 'partial') && (
              <button
                type="button"
                onClick={onMarkAsCorrect}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-correct-border bg-surface px-3.5 py-2 text-xs font-medium text-correct transition-colors hover:bg-canvas"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.v2Quiz.markAsCorrect}</span>
              </button>
            )}
        </div>

        <button
          type="button"
          onClick={onNext}
          className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
        >
          <span>
            {isLastQuestion
              ? t.quiz.feedback.viewResults
              : t.quiz.feedback.nextQuestion}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
