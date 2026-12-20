import { describe, expect, it } from 'vitest';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import {
  createRetryMistakesSession,
  getMissedQuestions,
} from '@/lib/quiz/retry';

describe('retry mistakes helpers', () => {
  it('filters only incorrect and partial questions and preserves context', () => {
    const col = createDemoCollection();
    const quiz = createDemoQuizSession({ collection: col, questionCount: 4 });
    quiz.studyPrompt = 'Bio prompt';
    quiz.teacherNotes = 'Focus on ATP yield';
    quiz.status = 'completed';
    quiz.results = {
      [quiz.questions[0].id]: {
        status: 'correct',
        score: 1,
        feedback: 'Good',
        evaluatedBy: 'deterministic',
      },
      [quiz.questions[1].id]: {
        status: 'incorrect',
        score: 0,
        feedback: 'Wrong',
        evaluatedBy: 'deterministic',
      },
      [quiz.questions[2].id]: {
        status: 'partial',
        score: 0.5,
        feedback: 'Almost',
        evaluatedBy: 'demo_rubric',
      },
      [quiz.questions[3].id]: {
        status: 'correct',
        score: 1,
        feedback: 'Good',
        evaluatedBy: 'deterministic',
      },
    };

    const missed = getMissedQuestions(quiz);
    expect(missed.map((q) => q.id)).toEqual([
      quiz.questions[1].id,
      quiz.questions[2].id,
    ]);

    const retry = createRetryMistakesSession(quiz, 'Bio — Mistakes Review');
    expect(retry).not.toBeNull();
    if (!retry) return;
    expect(retry.id).not.toBe(quiz.id);
    expect(retry.title).toBe('Bio — Mistakes Review');
    expect(retry.status).toBe('in_progress');
    expect(retry.mode).toBe('practice');
    expect(retry.questions).toHaveLength(2);
    expect(retry.answers).toEqual({});
    expect(retry.results).toEqual({});
    expect(retry.currentIndex).toBe(0);
    expect(retry.elapsedSeconds).toBe(0);
    expect(retry.studyPrompt).toBe('Bio prompt');
    expect(retry.teacherNotes).toBe('Focus on ATP yield');
    expect(retry.sourceDocumentIds).toEqual(quiz.sourceDocumentIds);
  });

  it('returns null when every question is correct', () => {
    const col = createDemoCollection();
    const quiz = createDemoQuizSession({ collection: col, questionCount: 2 });
    quiz.status = 'completed';
    quiz.results = Object.fromEntries(
      quiz.questions.map((q) => [
        q.id,
        {
          status: 'correct' as const,
          score: 1,
          feedback: 'Great',
          evaluatedBy: 'deterministic' as const,
        },
      ])
    );

    expect(getMissedQuestions(quiz)).toHaveLength(0);
    expect(createRetryMistakesSession(quiz, 'Review')).toBeNull();
  });

  it('includes skipped questions in missed questions and retry sessions', () => {
    const col = createDemoCollection();
    const quiz = createDemoQuizSession({ collection: col, questionCount: 2 });
    quiz.status = 'completed';
    quiz.results = {
      [quiz.questions[0].id]: {
        status: 'correct',
        score: 1,
        feedback: '',
        evaluatedBy: 'deterministic',
      },
      [quiz.questions[1].id]: {
        status: 'skipped',
        score: 0,
        feedback: '',
        evaluatedBy: 'deterministic',
      },
    };

    const missed = getMissedQuestions(quiz);
    expect(missed.map((q) => q.id)).toEqual([quiz.questions[1].id]);

    const retry = createRetryMistakesSession(quiz, 'Review');
    expect(retry?.questions).toHaveLength(1);
    expect(retry?.questions[0].id).toBe(quiz.questions[1].id);
  });
});
