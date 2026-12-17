'use client';

import { ArrowRight, BookOpen, Check, Circle, Minus, X } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { interpolate } from '@/lib/i18n';
import type { TranslationDictionary } from '@/lib/i18n/locales/en';
import type {
  GradingResult,
  QuizQuestion,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { cn } from '@/lib/utils';

interface FeedbackPanelProps {
  question: QuizQuestion;
  userAnswer: UserAnswer;
  result: GradingResult;
  language?: string;
  isLastQuestion: boolean;
  onNext: () => void;
}

export function formatUserAnswerSummary(
  question: QuizQuestion,
  answer: UserAnswer,
  fb?: TranslationDictionary['quiz']['feedback']
): string {
  if (
    question.type === 'single_choice' ||
    question.type === 'multiple_select' ||
    question.type === 'true_false'
  ) {
    return answer.selectedOptions?.length
      ? answer.selectedOptions.join(', ')
      : fb?.noSelection ?? 'No selection';
  }
  if (question.type === 'short_answer') {
    return answer.textAnswer?.trim() || fb?.noWrittenResponse || 'No written response';
  }
  if (question.type === 'fill_in_blank') {
    return answer.blankAnswers?.some((b) => b.trim())
      ? answer.blankAnswers.map((b) => b.trim() || '—').join(' · ')
      : fb?.noEntry ?? 'No entry';
  }
  if (question.type === 'matching') {
    const entries = Object.entries(answer.matchedPairs ?? {}).filter(
      ([, v]) => Boolean(v)
    );
    return entries.length
      ? entries.map(([k, v]) => `${k} → ${v}`).join('; ')
      : fb?.noPairsMatched ?? 'No pairs matched';
  }
  if (question.type === 'ordering') {
    return answer.orderedItems?.length
      ? answer.orderedItems.map((item, i) => `${i + 1}. ${item}`).join(' → ')
      : fb?.initialOrder ?? 'Initial order';
  }
  return '—';
}

export function formatCorrectAnswerSummary(question: QuizQuestion): string {
  if (question.type === 'matching') {
    return question.matchingPairs
      .map((p) => `${p.left} → ${p.right}`)
      .join('; ');
  }
  if (question.type === 'ordering') {
    return question.orderingItems
      .map((item, i) => `${i + 1}. ${item}`)
      .join(' → ');
  }
  return question.correctAnswer.join(' · ');
}

export function FeedbackPanel({
  question,
  userAnswer,
  result,
  isLastQuestion,
  onNext,
}: FeedbackPanelProps) {
  const { t } = useI18n();
  const isCorrect = result.status === 'correct';
  const isPartial = result.status === 'partial';

  const statusHeadline = isCorrect
    ? t.quiz.feedback.correct
    : isPartial
      ? interpolate(t.quiz.feedback.partial, {
          pct: Math.round(result.score * 100),
        })
      : t.quiz.feedback.incorrect;

  const sourceParts = [
    question.source.filename,
    question.source.page ? `p. ${question.source.page}` : null,
    question.source.section,
  ].filter(Boolean);

  return (
    <section
      aria-live="polite"
      className={cn(
        'feedback-reveal mt-6 rounded-[8px] border p-5 sm:p-6',
        isCorrect && 'border-correct-border bg-correct-bg',
        isPartial && 'border-partial-border bg-partial-bg',
        !isCorrect && !isPartial && 'border-incorrect-border bg-incorrect-bg'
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
              !isCorrect && !isPartial && 'bg-incorrect'
            )}
          >
            {isCorrect ? (
              <Check className="h-4 w-4 stroke-[2.5]" />
            ) : isPartial ? (
              <Minus className="h-4 w-4 stroke-[2.5]" />
            ) : (
              <X className="h-4 w-4 stroke-[2.5]" />
            )}
          </span>
          <h2
            className={cn(
              'text-base font-semibold',
              isCorrect && 'text-correct',
              isPartial && 'text-partial',
              !isCorrect && !isPartial && 'text-incorrect'
            )}
          >
            {statusHeadline}
          </h2>
        </div>

        {result.evaluatedBy === 'demo_rubric' && (
          <span className="rounded-[4px] border border-partial-border bg-surface px-2 py-0.5 font-mono text-[11px] text-partial">
            {t.quiz.feedback.demoRubric}
          </span>
        )}
      </div>

      {result.feedback && (
        <p className="mt-2.5 text-sm leading-relaxed text-ink">
          {result.feedback}
        </p>
      )}

      {!isCorrect && (
        <div className="mt-4 space-y-2 rounded-[6px] border border-border-subtle bg-surface p-3.5 text-sm">
          <div className="flex items-start gap-2 text-incorrect">
            <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <span className="font-medium">{t.quiz.feedback.yourAnswer} </span>
              <span className="text-ink">
                {formatUserAnswerSummary(question, userAnswer, t.quiz.feedback)}
              </span>
            </div>
          </div>
          <div className="flex items-start gap-2 text-correct">
            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <span className="font-medium">
                {t.quiz.feedback.correctAnswer}{' '}
              </span>
              <span className="text-ink">
                {formatCorrectAnswerSummary(question)}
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
        <p className="leading-relaxed">
          <span className="font-semibold">{t.quiz.feedback.explanation} </span>
          {question.explanation}
        </p>

        {!isCorrect && (result.misconception || question.misconceptionNote) && (
          <p className="leading-relaxed text-ink-secondary">
            <span className="font-semibold text-ink">
              {t.quiz.feedback.misconception}{' '}
            </span>
            {result.misconception || question.misconceptionNote}
          </p>
        )}
      </div>

      {sourceParts.length > 0 && (
        <div className="mt-4 rounded-[6px] border border-border-subtle bg-surface px-3 py-2 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <BookOpen className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
            <span className="font-medium text-ink">
              {t.quiz.feedback.source}
            </span>
            <span>{sourceParts.join(' · ')}</span>
          </div>
          {question.source.excerpt && (
            <details className="mt-1.5">
              <summary className="cursor-pointer font-sans text-xs font-medium text-accent-text hover:underline">
                {t.quiz.feedback.viewExcerpt}
              </summary>
              <blockquote className="mt-1.5 border-l-2 border-border-strong pl-2.5 font-sans text-xs italic text-ink-secondary">
                &ldquo;{question.source.excerpt}&rdquo;
              </blockquote>
            </details>
          )}
        </div>
      )}

      <div className="mt-5 flex justify-end">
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
