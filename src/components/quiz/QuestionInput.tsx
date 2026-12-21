'use client';

import { ArrowDown, ArrowUp, Check, X } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { interpolate } from '@/lib/i18n';
import type {
  GradingResult,
  QuizQuestion,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { cn, deterministicShuffle } from '@/lib/utils';

interface QuestionInputProps {
  question: QuizQuestion;
  answer: UserAnswer;
  disabled: boolean;
  revealResult?: GradingResult;
  onChange: (next: UserAnswer) => void;
  onSubmitShortcut?: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function QuestionInput({
  question,
  answer,
  disabled,
  revealResult,
  onChange,
  onSubmitShortcut,
}: QuestionInputProps) {
  const { t } = useI18n();

  if (question.type === 'single_choice') {
    const selected = answer.selectedOptions?.[0] ?? '';
    const correctVal = (question.correctAnswer[0] ?? '').trim().toLowerCase();
    return (
      <fieldset disabled={disabled} className="space-y-2.5">
        <legend className="visually-hidden">
          {interpolate(t.quiz.inputs.selectOneAria, {
            question: question.question,
          })}
        </legend>
        {question.options.map((opt, idx) => {
          const id = `${question.id}-opt-${idx}`;
          const isChecked = selected === opt;
          const isCorrectOption =
            Boolean(revealResult) &&
            opt.trim().toLowerCase() === correctVal;
          const isWrongSelected =
            Boolean(revealResult) && isChecked && !isCorrectOption;
          return (
            <label
              key={id}
              htmlFor={id}
              className={cn(
                'flex min-h-12 cursor-pointer items-start gap-3.5 rounded-[7px] border px-4 py-3 text-[0.95rem] leading-snug transition-colors focus-within:ring-2 focus-within:ring-accent-text focus-within:ring-offset-1',
                isCorrectOption
                  ? 'border-correct-border bg-correct-bg text-ink ring-1 ring-correct-border'
                  : isWrongSelected
                    ? 'border-incorrect-border bg-incorrect-bg text-ink ring-1 ring-incorrect-border'
                    : isChecked
                      ? 'border-accent-solid bg-accent-soft text-ink ring-1 ring-accent-border'
                      : 'border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-canvas',
                disabled && 'cursor-default opacity-90'
              )}
            >
              <input
                type="radio"
                id={id}
                name={`q-${question.id}`}
                value={opt}
                checked={isChecked}
                onChange={() => onChange({ selectedOptions: [opt] })}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border font-mono text-xs font-medium',
                  isCorrectOption
                    ? 'border-correct bg-correct text-white'
                    : isWrongSelected
                      ? 'border-incorrect bg-incorrect text-white'
                      : isChecked
                        ? 'border-accent-solid bg-accent-solid text-white'
                        : 'border-border-strong bg-canvas text-ink-secondary'
                )}
              >
                {LETTERS[idx] ?? idx + 1}
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                <RichText text={opt} inline />
              </span>
              {isCorrectOption ? (
                <span
                  aria-hidden="true"
                  className="ml-auto mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-correct text-white"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
              ) : isWrongSelected ? (
                <span
                  aria-hidden="true"
                  className="ml-auto mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-incorrect text-white"
                >
                  <X className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
              ) : isChecked ? (
                <span
                  aria-hidden="true"
                  className="ml-auto mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-solid text-white"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
              ) : null}
            </label>
          );
        })}
      </fieldset>
    );
  }

  if (question.type === 'multiple_select') {
    const selected = new Set(answer.selectedOptions ?? []);
    const toggle = (opt: string) => {
      const next = new Set(selected);
      if (next.has(opt)) next.delete(opt);
      else next.add(opt);
      onChange({ selectedOptions: Array.from(next) });
    };

    return (
      <fieldset disabled={disabled} className="space-y-2.5">
        <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-ink-muted">
          {t.quiz.inputs.selectAllHint}
        </legend>
        {question.options.map((opt, idx) => {
          const id = `${question.id}-chk-${idx}`;
          const isChecked = selected.has(opt);
          return (
            <label
              key={id}
              htmlFor={id}
              className={cn(
                'flex min-h-12 cursor-pointer items-start gap-3.5 rounded-[7px] border px-4 py-3 text-[0.95rem] leading-snug transition-colors focus-within:ring-2 focus-within:ring-accent-text focus-within:ring-offset-1',
                isChecked
                  ? 'border-accent-solid bg-accent-soft text-ink ring-1 ring-accent-border'
                  : 'border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-canvas',
                disabled && 'cursor-default opacity-90'
              )}
            >
              <input
                type="checkbox"
                id={id}
                name={`q-${question.id}`}
                value={opt}
                checked={isChecked}
                onChange={() => toggle(opt)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                  isChecked
                    ? 'border-accent-solid bg-accent-solid text-white'
                    : 'border-border-strong bg-canvas'
                )}
              >
                {isChecked && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
              </span>
              <span className="min-w-0 flex-1">
                <RichText text={opt} inline />
              </span>
            </label>
          );
        })}
      </fieldset>
    );
  }

  if (question.type === 'true_false') {
    const selected = answer.selectedOptions?.[0] ?? '';
    return (
      <fieldset disabled={disabled} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <legend className="visually-hidden">
          {interpolate(t.quiz.inputs.trueFalseAria, {
            question: question.question,
          })}
        </legend>
        {question.options.map((opt, idx) => {
          const id = `${question.id}-tf-${idx}`;
          const isChecked = selected === opt;
          return (
            <label
              key={id}
              htmlFor={id}
              className={cn(
                'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[7px] border px-4 py-3 text-base font-medium transition-colors focus-within:ring-2 focus-within:ring-accent-text focus-within:ring-offset-1',
                isChecked
                  ? 'border-accent-solid bg-accent-soft text-accent-text ring-1 ring-accent-border'
                  : 'border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-canvas',
                disabled && 'cursor-default opacity-90'
              )}
            >
              <input
                type="radio"
                id={id}
                name={`q-${question.id}`}
                value={opt}
                checked={isChecked}
                onChange={() => onChange({ selectedOptions: [opt] })}
                className="sr-only"
              />
              {isChecked && (
                <Check className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
              )}
              <span>
                <RichText text={opt} inline />
              </span>
            </label>
          );
        })}
      </fieldset>
    );
  }

  if (question.type === 'short_answer') {
    const text = answer.textAnswer ?? '';
    const inputId = `${question.id}-short`;
    const hintId = `${question.id}-short-hint`;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;

    return (
      <div className="space-y-2">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-ink"
        >
          {t.quiz.inputs.writtenResponseLabel}
        </label>
        <p id={hintId} className="text-xs text-ink-muted">
          {t.quiz.inputs.writtenResponseHint}
        </p>
        <textarea
          id={inputId}
          rows={5}
          disabled={disabled}
          value={text}
          aria-describedby={hintId}
          placeholder={t.quiz.inputs.writtenResponsePlaceholder}
          onChange={(e) => onChange({ textAnswer: e.target.value })}
          onKeyDown={(e) => {
            if (
              !e.nativeEvent.isComposing &&
              (e.metaKey || e.ctrlKey) &&
              e.key === 'Enter' &&
              onSubmitShortcut
            ) {
              e.preventDefault();
              onSubmitShortcut();
            }
          }}
          className="w-full rounded-[7px] border border-border-strong bg-surface px-3.5 py-3 text-base text-ink placeholder:text-ink-muted disabled:bg-canvas disabled:opacity-90"
        />
        <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
          <span>
            {words} {words === 1 ? t.common.word : t.common.words}
          </span>
          <span className="hidden sm:inline">
            {t.quiz.inputs.submitShortcut}
          </span>
        </div>
      </div>
    );
  }

  if (question.type === 'fill_in_blank') {
    const blankCount = Math.max(1, question.correctAnswer.length);
    const values = answer.blankAnswers ?? Array(blankCount).fill('');

    const updateBlank = (idx: number, val: string) => {
      const next = Array.from({ length: blankCount }, (_, i) => values[i] ?? '');
      next[idx] = val;
      onChange({ blankAnswers: next });
    };

    return (
      <div className="space-y-3">
        {Array.from({ length: blankCount }, (_, idx) => {
          const inputId = `${question.id}-blank-${idx}`;
          return (
            <div key={inputId} className="space-y-1.5">
              <label
                htmlFor={inputId}
                className="block text-sm font-medium text-ink"
              >
                {blankCount === 1
                  ? t.quiz.inputs.missingTermLabel
                  : interpolate(t.quiz.inputs.blankNumberLabel, {
                      num: idx + 1,
                    })}
              </label>
              <input
                id={inputId}
                type="text"
                disabled={disabled}
                value={values[idx] ?? ''}
                onChange={(e) => updateBlank(idx, e.target.value)}
                onKeyDown={(e) => {
                  if (
                    !e.nativeEvent.isComposing &&
                    e.key === 'Enter' &&
                    onSubmitShortcut
                  ) {
                    e.preventDefault();
                    onSubmitShortcut();
                  }
                }}
                placeholder={t.quiz.inputs.typeAnswerPlaceholder}
                className="min-h-12 w-full rounded-[7px] border border-border-strong bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted disabled:bg-canvas disabled:opacity-90"
              />
            </div>
          );
        })}
      </div>
    );
  }

  if (question.type === 'matching') {
    const rightOptions =
      question.shuffledMatchingRight ??
      deterministicShuffle(
        question.matchingPairs.map((p) => p.right),
        `${question.id}-match`
      );
    const matched = answer.matchedPairs ?? {};

    const updateMatch = (left: string, right: string) => {
      onChange({
        matchedPairs: {
          ...matched,
          [left]: right,
        },
      });
    };

    return (
      <div className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          {t.quiz.inputs.matchingHint}
        </p>
        <div className="divide-y divide-border-subtle rounded-[7px] border border-border-subtle bg-surface">
          {question.matchingPairs.map((pair, idx) => {
            const selectId = `${question.id}-match-${idx}`;
            return (
              <div
                key={selectId}
                className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-[1fr_1.15fr] sm:items-center sm:gap-4"
              >
                <label
                  htmlFor={selectId}
                  className="text-sm font-medium text-ink"
                >
                  <RichText text={pair.left} inline />
                </label>
                <select
                  id={selectId}
                  disabled={disabled}
                  value={matched[pair.left] ?? ''}
                  onChange={(e) => updateMatch(pair.left, e.target.value)}
                  className="min-h-11 w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink disabled:opacity-90"
                >
                  <option value="">{t.quiz.inputs.chooseMatch}</option>
                  {rightOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (question.type === 'ordering') {
    const currentOrder =
      answer.orderedItems &&
      answer.orderedItems.length === question.orderingItems.length
        ? answer.orderedItems
        : question.shuffledOrderingItems ??
          deterministicShuffle(question.orderingItems, `${question.id}-order`);

    const moveItem = (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= currentOrder.length) return;
      const next = [...currentOrder];
      [next[index], next[target]] = [next[target], next[index]];
      onChange({ orderedItems: next });
    };

    return (
      <div className="space-y-2.5">
        <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          {t.quiz.inputs.orderingHint}
        </p>
        <ol className="space-y-2">
          {currentOrder.map((item, idx) => (
            <li
              key={item}
              className="flex min-h-12 items-center justify-between gap-3 rounded-[7px] border border-border-subtle bg-surface px-3.5 py-2.5"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] bg-subtle font-mono text-xs font-medium text-ink-secondary">
                  {idx + 1}
                </span>
                <span className="text-sm leading-snug text-ink">
                  <RichText text={item} inline />
                </span>
              </div>
              {!disabled && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    aria-label={interpolate(t.quiz.inputs.moveUpAria, { item })}
                    title={interpolate(t.quiz.inputs.moveUpAria, { item })}
                    className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-border-subtle bg-canvas text-ink transition-colors hover:border-border-strong hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === currentOrder.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    aria-label={interpolate(t.quiz.inputs.moveDownAria, {
                      item,
                    })}
                    title={interpolate(t.quiz.inputs.moveDownAria, { item })}
                    className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-border-subtle bg-canvas text-ink transition-colors hover:border-border-strong hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return null;
}
