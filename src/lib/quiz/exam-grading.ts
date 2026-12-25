import type {
  GradingResult,
  QuizQuestion,
  QuizSession,
  UserAnswer,
} from '@/lib/schemas/quiz';
import { deterministicShuffle } from '@/lib/utils';

export function makeSkippedResult(): GradingResult {
  return {
    status: 'skipped',
    score: 0,
    feedback: '',
    evaluatedBy: 'deterministic',
  };
}

export function hasProvidedAnswer(q: QuizQuestion, ans?: UserAnswer): boolean {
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

/**
 * Grades an exam session incrementally, skipping any question that already has
 * a saved result and calling `onProgressSave` after each newly graded item so
 * a transient failure never discards completed grades.
 */
export async function gradeExamIncrementally(
  session: QuizSession,
  evaluateQuestion: (
    q: QuizQuestion,
    ans: UserAnswer,
    session: QuizSession
  ) => Promise<GradingResult>,
  onProgressSave: (
    updated: QuizSession,
    progress: { done: number; total: number }
  ) => Promise<void>
): Promise<QuizSession> {
  const nextResults: Record<string, GradingResult> = {
    ...session.results,
  };
  const nextAnswers: Record<string, UserAnswer> = {
    ...session.answers,
  };
  const total = session.questions.length;
  let done = 0;

  let workingQuiz: QuizSession = session;

  for (const q of session.questions) {
    if (nextResults[q.id]) {
      done += 1;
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

    let result: GradingResult;
    if (q.type !== 'ordering' && !hasProvidedAnswer(q, ans)) {
      result = makeSkippedResult();
    } else {
      nextAnswers[q.id] = ans;
      result = await evaluateQuestion(q, ans, workingQuiz);
    }

    nextResults[q.id] = result;
    done += 1;
    workingQuiz = {
      ...workingQuiz,
      updatedAt: new Date().toISOString(),
      answers: { ...nextAnswers },
      results: { ...nextResults },
    };
    await onProgressSave(workingQuiz, { done, total });
  }

  const now = new Date().toISOString();
  return {
    ...workingQuiz,
    status: 'completed',
    completedAt: now,
    updatedAt: now,
  };
}
