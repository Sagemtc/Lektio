import type { TranslationDictionary } from '@/lib/i18n/locales/en';
import type { QuizQuestion, UserAnswer } from '@/lib/schemas/quiz';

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
    return (
      answer.textAnswer?.trim() || fb?.noWrittenResponse || 'No written response'
    );
  }
  if (question.type === 'fill_in_blank') {
    return answer.blankAnswers?.some((b) => b.trim())
      ? answer.blankAnswers.map((b) => b.trim() || '—').join(', ')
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
  return question.correctAnswer.join(', ');
}
