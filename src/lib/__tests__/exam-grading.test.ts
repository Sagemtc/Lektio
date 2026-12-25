import { describe, expect, it, vi } from 'vitest';
import { gradeExamIncrementally } from '@/lib/quiz/exam-grading';
import type { QuizQuestion, QuizSession } from '@/lib/schemas/quiz';

function makeQuestion(id: string): QuizQuestion {
  return {
    id,
    type: 'short_answer',
    question: `Question ${id}`,
    difficulty: 'medium',
    cognitiveLevel: 'conceptual',
    topic: 'General',
    options: [],
    correctAnswer: ['Expected'],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation: 'Because.',
    misconceptionNote: '',
    source: { filename: 'notes.md', page: 1, section: null, excerpt: null },
  };
}

function makeExamSession(): QuizSession {
  return {
    id: 'exam-1',
    collectionId: 'col-1',
    collectionTitle: 'Exam',
    title: 'Exam Session',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    status: 'in_progress',
    mode: 'exam',
    language: 'en',
    difficulty: 'medium',
    generatedBy: 'gemini',
    sourceDocumentIds: [],
    focusTopics: [],
    questions: [makeQuestion('q1'), makeQuestion('q2'), makeQuestion('q3')],
    currentIndex: 2,
    answers: {
      q1: { textAnswer: 'Answer 1' },
      q2: { textAnswer: 'Answer 2' },
    },
    results: {},
    elapsedSeconds: 30,
  };
}

describe('gradeExamIncrementally', () => {
  it('persists grades as they arrive and skips already-graded items on retry', async () => {
    const saved: QuizSession[] = [];
    const session = makeExamSession();
    let failOnce = true;

    const evaluate = vi.fn(async (q: QuizQuestion) => {
      if (q.id === 'q2' && failOnce) {
        failOnce = false;
        throw new Error('429 rate limit');
      }
      return {
        status: 'correct' as const,
        score: 1,
        feedback: `OK ${q.id}`,
        evaluatedBy: 'gemini' as const,
      };
    });

    await expect(
      gradeExamIncrementally(session, evaluate, async (updated) => {
        saved.push(updated);
      })
    ).rejects.toThrow('429 rate limit');

    // q1 was persisted before q2 failed
    expect(saved).toHaveLength(1);
    expect(saved[0].results.q1?.status).toBe('correct');
    expect(saved[0].results.q2).toBeUndefined();

    // Retrying with the partially saved session must NOT re-evaluate q1
    evaluate.mockClear();
    const completed = await gradeExamIncrementally(
      saved[0],
      evaluate,
      async (updated) => {
        saved.push(updated);
      }
    );

    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(evaluate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'q2' }),
      expect.objectContaining({ textAnswer: 'Answer 2' }),
      expect.anything()
    );
    expect(completed.status).toBe('completed');
    expect(completed.results.q1?.status).toBe('correct');
    expect(completed.results.q2?.status).toBe('correct');
    expect(completed.results.q3?.status).toBe('skipped');
  });
});
