import { describe, expect, it } from 'vitest';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import {
  gradeDeterministicQuestion,
  gradeShortAnswerDemoRubric,
} from '@/lib/quiz/grading';
import type { QuizQuestion } from '@/lib/schemas/quiz';

const baseFields = {
  difficulty: 'medium' as const,
  cognitiveLevel: 'conceptual' as const,
  topic: 'Biology',
  acceptableAlternatives: [],
  gradingCriteria: [],
  partialCreditGuidance: '',
  matchingPairs: [],
  orderingItems: [],
  explanation: 'Because.',
  misconceptionNote: 'Common mistake.',
  source: {
    filename: 'notes.md',
    page: 1,
    section: 'Intro',
    excerpt: null,
  },
};

describe('quiz grading', () => {
  it('grades single_choice and true_false accurately', () => {
    const q: QuizQuestion = {
      ...baseFields,
      id: 'q1',
      type: 'single_choice',
      question: 'Which organelle makes ATP?',
      options: ['Nucleus', 'Mitochondrion', 'Ribosome'],
      correctAnswer: ['Mitochondrion'],
    };
    expect(
      gradeDeterministicQuestion(q, { selectedOptions: ['Mitochondrion'] }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(q, { selectedOptions: ['Nucleus'] }).status
    ).toBe('incorrect');
  });

  it('awards partial credit for multiple_select without wrong options', () => {
    const q: QuizQuestion = {
      ...baseFields,
      id: 'q2',
      type: 'multiple_select',
      question: 'Select inhibitors of PFK-1',
      options: ['ATP', 'Citrate', 'AMP', 'ADP'],
      correctAnswer: ['ATP', 'Citrate'],
    };
    expect(
      gradeDeterministicQuestion(q, { selectedOptions: ['ATP', 'Citrate'] }).status
    ).toBe('correct');
    const partial = gradeDeterministicQuestion(q, { selectedOptions: ['ATP'] });
    expect(partial.status).toBe('partial');
    expect(partial.score).toBe(0.5);
    expect(
      gradeDeterministicQuestion(q, { selectedOptions: ['ATP', 'AMP'] }).status
    ).toBe('incorrect');
  });

  it('grades fill_in_blank strictly without typo tolerance', () => {
    const q: QuizQuestion = {
      ...baseFields,
      id: 'q3',
      type: 'fill_in_blank',
      question: '___ is the final electron acceptor.',
      options: [],
      correctAnswer: ['oxygen'],
      acceptableAlternatives: ['O2'],
    };
    expect(
      gradeDeterministicQuestion(q, { blankAnswers: ['O2'] }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(q, { blankAnswers: ['oxigen'] }).status
    ).toBe('incorrect');
    expect(
      gradeDeterministicQuestion(q, { blankAnswers: ['nitrogen'] }).status
    ).toBe('incorrect');

    const nitrateQ: QuizQuestion = {
      ...baseFields,
      id: 'q3-nitrate',
      type: 'fill_in_blank',
      question: 'The ion NO3− is called ___.',
      options: [],
      correctAnswer: ['Nitrate'],
      acceptableAlternatives: [],
    };
    expect(
      gradeDeterministicQuestion(nitrateQ, { blankAnswers: ['Nitrite'] }).status
    ).toBe('incorrect');
    expect(
      gradeDeterministicQuestion(nitrateQ, { blankAnswers: ['nitrate'] }).status
    ).toBe('correct');
  });

  it('preserves prime and factorial symbols and matches choices verbatim', () => {
    const primeChoice: QuizQuestion = {
      ...baseFields,
      id: 'q-prime-mc',
      type: 'single_choice',
      question: 'Which notation denotes the derivative of f?',
      options: ['f(x)', "f'(x)", 'F(x)'],
      correctAnswer: ["f'(x)"],
    };
    expect(
      gradeDeterministicQuestion(primeChoice, { selectedOptions: ["f'(x)"] }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(primeChoice, { selectedOptions: ['f(x)'] }).status
    ).toBe('incorrect');
    expect(
      gradeDeterministicQuestion(primeChoice, { selectedOptions: ['F(x)'] }).status
    ).toBe('incorrect');

    const primeBlank: QuizQuestion = {
      ...baseFields,
      id: 'q-prime-fib',
      type: 'fill_in_blank',
      question: 'Write the derivative notation for f: ___',
      options: [],
      correctAnswer: ["f'(x)"],
    };
    expect(
      gradeDeterministicQuestion(primeBlank, { blankAnswers: ['f(x)'] }).status
    ).toBe('incorrect');
    expect(
      gradeDeterministicQuestion(primeBlank, { blankAnswers: ["f'(x)"] }).status
    ).toBe('correct');

    const factBlank: QuizQuestion = {
      ...baseFields,
      id: 'q-fact-fib',
      type: 'fill_in_blank',
      question: 'Number of permutations of n distinct items: ___',
      options: [],
      correctAnswer: ['n!'],
    };
    expect(
      gradeDeterministicQuestion(factBlank, { blankAnswers: ['n'] }).status
    ).toBe('incorrect');
    expect(
      gradeDeterministicQuestion(factBlank, { blankAnswers: ['n!'] }).status
    ).toBe('correct');
  });

  it('keeps every demo choice question correctAnswer verbatim in options', () => {
    const col = createDemoCollection();
    const bioQuiz = createDemoQuizSession({
      collection: col,
      questionCount: 20,
    });
    const mathQuiz = createDemoQuizSession({
      collection: { ...col, documents: [], studyPrompt: 'Quadratic equations' },
      questionCount: 20,
    });
    for (const q of [...bioQuiz.questions, ...mathQuiz.questions]) {
      if (
        q.type === 'single_choice' ||
        q.type === 'multiple_select' ||
        q.type === 'true_false'
      ) {
        const optionSet = new Set(q.options.map((o) => o.trim()));
        for (const ans of q.correctAnswer) {
          expect(optionSet.has(ans.trim())).toBe(true);
        }
      }
    }
  });

  it('grades matching and ordering with partial credit', () => {
    const matchQ: QuizQuestion = {
      ...baseFields,
      id: 'q4',
      type: 'matching',
      question: 'Match',
      options: [],
      correctAnswer: [],
      matchingPairs: [
        { left: 'A', right: '1' },
        { left: 'B', right: '2' },
        { left: 'C', right: '3' },
        { left: 'D', right: '4' },
      ],
    };
    expect(
      gradeDeterministicQuestion(matchQ, {
        matchedPairs: { A: '1', B: '2', C: '3', D: '4' },
      }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(matchQ, {
        matchedPairs: { A: '1', B: '2', C: '4', D: '3' },
      }).status
    ).toBe('partial');

    const orderQ: QuizQuestion = {
      ...baseFields,
      id: 'q5',
      type: 'ordering',
      question: 'Order',
      options: [],
      correctAnswer: [],
      orderingItems: ['Step 1', 'Step 2', 'Step 3', 'Step 4'],
    };
    expect(
      gradeDeterministicQuestion(orderQ, {
        orderedItems: ['Step 1', 'Step 2', 'Step 3', 'Step 4'],
      }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(orderQ, {
        orderedItems: ['Step 1', 'Step 2', 'Step 4', 'Step 3'],
      }).status
    ).toBe('partial');
  });

  it('evaluates short_answer via demo rubric', () => {
    const shortQ: QuizQuestion = {
      ...baseFields,
      id: 'q6',
      type: 'short_answer',
      question: 'Why does fermentation occur?',
      options: [],
      correctAnswer: ['Regenerates NAD+ so glycolysis continues.'],
      gradingCriteria: [
        { concept: 'Regenerates NAD+ from NADH', weight: 0.6, required: true },
        { concept: 'Allows glycolysis to continue', weight: 0.4, required: true },
      ],
    };
    const res = gradeShortAnswerDemoRubric(
      shortQ,
      'It regenerates NAD+ so glycolysis can continue without oxygen.'
    );
    expect(res.status).toBe('correct');
    expect(res.evaluatedBy).toBe('demo_rubric');
  });

  it('grades mathematical fill_in_blank answers accurately across decimals, commas, fractions, and expressions', () => {
    const decimalQ: QuizQuestion = {
      ...baseFields,
      id: 'q-math-1',
      type: 'fill_in_blank',
      question: 'Solve 2x = 7. x = ___',
      options: [],
      correctAnswer: ['3.5'],
      acceptableAlternatives: ['7/2'],
    };
    expect(
      gradeDeterministicQuestion(decimalQ, { blankAnswers: ['3.5'] }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(decimalQ, { blankAnswers: ['3,5'] }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(decimalQ, { blankAnswers: ['7/2'] }).status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(decimalQ, { blankAnswers: ['35'] }).status
    ).toBe('incorrect');

    const exprQ: QuizQuestion = {
      ...baseFields,
      id: 'q-math-2',
      type: 'fill_in_blank',
      question: 'Factor x² - x - 6: ___',
      options: [],
      correctAnswer: ['(x + 2)(x - 3)'],
      acceptableAlternatives: [],
    };
    expect(
      gradeDeterministicQuestion(exprQ, { blankAnswers: ['(x + 2)(x − 3)'] })
        .status
    ).toBe('correct');
    expect(
      gradeDeterministicQuestion(exprQ, { blankAnswers: ['x + 2x - 3'] }).status
    ).toBe('incorrect');

    const bigNumQ: QuizQuestion = {
      ...baseFields,
      id: 'q-math-3',
      type: 'fill_in_blank',
      question: '10^5 = ___',
      options: [],
      correctAnswer: ['100000'],
      acceptableAlternatives: [],
    };
    // Numeric values must never false-match via 1-char Levenshtein typo tolerance
    expect(
      gradeDeterministicQuestion(bigNumQ, { blankAnswers: ['200000'] }).status
    ).toBe('incorrect');
  });
});
