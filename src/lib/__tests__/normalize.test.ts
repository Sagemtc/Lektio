import { describe, expect, it } from 'vitest';
import { validateAndNormalizeQuestions } from '@/lib/quiz/normalize';
import type { GeminiQuestion } from '@/lib/schemas/quiz';

const base: Omit<GeminiQuestion, 'type' | 'question' | 'options' | 'correctAnswer'> = {
  difficulty: 'medium',
  cognitiveLevel: 'conceptual',
  topic: 'Topic',
  acceptableAlternatives: [],
  gradingCriteria: [],
  partialCreditGuidance: '',
  matchingPairs: [],
  orderingItems: [],
  explanation: 'Explanation',
  misconceptionNote: 'Misconception',
  hints: [],
  source: { filename: 'doc.md', page: 1, section: 'Sec', excerpt: null },
};

describe('validateAndNormalizeQuestions', () => {
  it('repairs fill_in_blank markers and case-insensitive single_choice answers', () => {
    const normalized = validateAndNormalizeQuestions([
      {
        ...base,
        type: 'single_choice',
        question: 'Pick A',
        options: ['Alpha', 'Beta'],
        correctAnswer: ['alpha'],
      },
      {
        ...base,
        type: 'fill_in_blank',
        question: 'The {{blank}} pumps protons.',
        options: [],
        correctAnswer: ['ETC'],
      },
    ]);

    expect(normalized).toHaveLength(2);
    expect(normalized[0].correctAnswer).toEqual(['Alpha']);
    expect(normalized[1].question).toBe('The ___ pumps protons.');
  });

  it('drops irrecoverably malformed questions without throwing', () => {
    const normalized = validateAndNormalizeQuestions([
      {
        ...base,
        type: 'single_choice',
        question: 'Broken',
        options: ['A', 'B'],
        correctAnswer: ['NonExistent'],
      },
      {
        ...base,
        type: 'ordering',
        question: 'Too short',
        options: [],
        correctAnswer: [],
        orderingItems: ['Only one'],
      },
    ]);
    expect(normalized).toHaveLength(0);
  });

  it('prefers exact option match and rejects ambiguous case-only collisions', () => {
    const normalized = validateAndNormalizeQuestions([
      {
        ...base,
        type: 'single_choice',
        question: 'Derivative vs antiderivative',
        options: ['f(x)', 'F(x)', "f'(x)"],
        correctAnswer: ['F(x)'],
      },
      {
        ...base,
        type: 'single_choice',
        question: 'Ambiguous case',
        options: ['f(x)', 'F(x)'],
        correctAnswer: ['f(X)'],
      },
    ]);
    expect(normalized).toHaveLength(1);
    expect(normalized[0].correctAnswer).toEqual(['F(x)']);
  });
});
