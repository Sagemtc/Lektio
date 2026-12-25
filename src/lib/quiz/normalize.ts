import type {
  GeminiQuestion,
  QuizQuestion,
} from '@/lib/schemas/quiz';
import { deterministicShuffle } from '@/lib/utils';

function matchOptionExactOrUnique(options: string[], answer: string): string | undefined {
  const trimmed = answer.trim();
  const exact = options.find((o) => o === trimmed);
  if (exact !== undefined) return exact;
  const lower = trimmed.toLowerCase();
  const ciMatches = options.filter((o) => o.toLowerCase() === lower);
  return ciMatches.length === 1 ? ciMatches[0] : undefined;
}

/**
 * Validate type-specific invariants on Gemini-generated questions,
 * repair minor formatting quirks, and drop irrecoverably malformed items.
 */
export function validateAndNormalizeQuestions(
  rawQuestions: GeminiQuestion[]
): QuizQuestion[] {
  const valid: QuizQuestion[] = [];

  for (const raw of rawQuestions) {
    const id = crypto.randomUUID();
    const questionText = raw.question.trim();
    if (!questionText) continue;

    const options = raw.options.map((o) => o.trim()).filter(Boolean);
    const correctAnswer = raw.correctAnswer.map((a) => a.trim()).filter(Boolean);
    const acceptableAlternatives = raw.acceptableAlternatives
      .map((a) => a.trim())
      .filter(Boolean);

    if (raw.type === 'single_choice') {
      if (options.length < 2 || correctAnswer.length === 0) continue;
      const matched = matchOptionExactOrUnique(options, correctAnswer[0]);
      if (!matched) continue;
      valid.push({
        ...raw,
        id,
        question: questionText,
        options,
        correctAnswer: [matched],
        acceptableAlternatives,
      });
      continue;
    }

    if (raw.type === 'multiple_select') {
      if (options.length < 3 || correctAnswer.length === 0) continue;
      const matched = correctAnswer
        .map((ans) => matchOptionExactOrUnique(options, ans))
        .filter((x): x is string => Boolean(x));
      if (matched.length === 0) continue;
      valid.push({
        ...raw,
        id,
        question: questionText,
        options,
        correctAnswer: Array.from(new Set(matched)),
        acceptableAlternatives,
      });
      continue;
    }

    if (raw.type === 'true_false') {
      const normalizedOptions =
        options.length === 2 ? options : ['True', 'False'];
      if (correctAnswer.length === 0) continue;
      const matched = matchOptionExactOrUnique(normalizedOptions, correctAnswer[0]);
      const fallbackMatch =
        matched ??
        (/^(true|wahr|richtig|yes|ja)$/i.test(correctAnswer[0])
          ? normalizedOptions[0]
          : /^(false|falsch|no|nein)$/i.test(correctAnswer[0])
            ? normalizedOptions[1]
            : null);
      if (!fallbackMatch) continue;
      valid.push({
        ...raw,
        id,
        question: questionText,
        options: normalizedOptions,
        correctAnswer: [fallbackMatch],
        acceptableAlternatives,
      });
      continue;
    }

    if (raw.type === 'short_answer') {
      if (correctAnswer.length === 0) continue;
      const criteria =
        raw.gradingCriteria.length > 0
          ? raw.gradingCriteria
          : [
              {
                concept: correctAnswer[0],
                weight: 1,
                required: true,
              },
            ];
      valid.push({
        ...raw,
        id,
        question: questionText,
        options: [],
        correctAnswer,
        acceptableAlternatives,
        gradingCriteria: criteria,
      });
      continue;
    }

    if (raw.type === 'fill_in_blank') {
      if (correctAnswer.length === 0) continue;
      // Normalize {{blank}} or [blank] or ____ to ___
      let normalizedQ = questionText
        .replace(/\{\{\s*blank\s*\}\}/gi, '___')
        .replace(/\[\s*blank\s*\]/gi, '___')
        .replace(/_{3,}/g, '___');

      const blankCount = (normalizedQ.match(/___/g) ?? []).length;
      if (blankCount === 0) {
        normalizedQ = `${normalizedQ} ___`;
      }
      const finalBlanks = (normalizedQ.match(/___/g) ?? []).length;
      const trimmedAnswers = correctAnswer.slice(0, finalBlanks);
      if (trimmedAnswers.length !== finalBlanks) continue;

      valid.push({
        ...raw,
        id,
        question: normalizedQ,
        options: [],
        correctAnswer: trimmedAnswers,
        acceptableAlternatives,
      });
      continue;
    }

    if (raw.type === 'matching') {
      const pairs = raw.matchingPairs
        .map((p) => ({ left: p.left.trim(), right: p.right.trim() }))
        .filter((p) => p.left && p.right);
      if (pairs.length < 2) continue;
      const shuffledRight = deterministicShuffle(
        pairs.map((p) => p.right),
        `${id}-match`
      );
      valid.push({
        ...raw,
        id,
        question: questionText,
        options: [],
        correctAnswer: [],
        matchingPairs: pairs,
        shuffledMatchingRight: shuffledRight,
      });
      continue;
    }

    if (raw.type === 'ordering') {
      const items = raw.orderingItems.map((i) => i.trim()).filter(Boolean);
      if (items.length < 3) continue;
      let shuffled = deterministicShuffle(items, `${id}-order`);
      // Avoid starting already in exact solved order when possible
      if (shuffled.every((item, idx) => item === items[idx]) && items.length >= 2) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      valid.push({
        ...raw,
        id,
        question: questionText,
        options: [],
        correctAnswer: [],
        orderingItems: items,
        shuffledOrderingItems: shuffled,
      });
    }
  }

  return valid;
}
