import { describe, expect, it } from 'vitest';
import { createDemoGeneratedFlashcards } from '@/lib/demo/mastery-demo';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import {
  computeRetrievability,
  createNewReviewCard,
  createReviewCardsFromQuiz,
  formatIntervalLabel,
  previewIntervals,
  scheduleReviewCard,
} from '@/lib/study/fsrs';

describe('FSRS spaced repetition engine', () => {
  const baseTime = new Date('2026-12-21T10:00:00.000Z');

  it('creates new cards in new state and schedules monotonically across ratings', () => {
    const card = createNewReviewCard({
      collectionId: 'col-1',
      topic: 'Glycolysis',
      front: 'Net ATP yield?',
      back: '2 ATP',
      now: baseTime,
    });

    expect(card.state).toBe('new');
    expect(card.reps).toBe(0);
    expect(computeRetrievability(card, baseTime)).toBe(0);

    const intervals = previewIntervals(card, baseTime);
    expect(intervals[1]).toBeLessThan(intervals[2]);
    expect(intervals[2]).toBeLessThan(intervals[3]);
    expect(intervals[3]).toBeLessThan(intervals[4]);

    const good = scheduleReviewCard(card, 3, baseTime);
    expect(good.state).toBe('review');
    expect(good.reps).toBe(1);
    expect(good.stability).toBeGreaterThan(0.5);
    expect(computeRetrievability(good, baseTime)).toBeCloseTo(1, 2);

    const later = new Date(baseTime.getTime() + good.stability * 86_400_000);
    expect(computeRetrievability(good, later)).toBeCloseTo(0.9, 1);

    const again = scheduleReviewCard(good, 1, later);
    expect(again.state).toBe('relearning');
    expect(again.lapses).toBe(1);
  });

  it('formats interval labels in English and German', () => {
    expect(formatIntervalLabel(0.007, 'en')).toBe('<10m');
    expect(formatIntervalLabel(0.007, 'de')).toBe('<10 Min.');
    expect(formatIntervalLabel(1, 'en')).toBe('1d');
    expect(formatIntervalLabel(4, 'de')).toBe('4 T.');
    expect(formatIntervalLabel(14, 'en')).toBe('2w');
    expect(formatIntervalLabel(30, 'en')).toBe('1mo');
    expect(formatIntervalLabel(60, 'de')).toBe('2 Mo.');
  });

  it('creates cards from missed, partial, skipped, guess, and confident mistakes with deduplication', () => {
    const col = createDemoCollection();
    const quiz = createDemoQuizSession({ collection: col, questionCount: 4 });
    const [q0, q1, q2, q3] = quiz.questions;

    quiz.answers[q0.id] = { confidence: 'certain' };
    quiz.results[q0.id] = {
      status: 'incorrect',
      score: 0,
      feedback: 'Wrong',
      evaluatedBy: 'deterministic',
    };

    quiz.answers[q1.id] = { confidence: 'guess' };
    quiz.results[q1.id] = {
      status: 'correct',
      score: 1,
      feedback: 'Lucky guess',
      evaluatedBy: 'deterministic',
    };

    quiz.answers[q2.id] = { confidence: 'certain' };
    quiz.results[q2.id] = {
      status: 'correct',
      score: 1,
      feedback: 'Solid',
      evaluatedBy: 'deterministic',
    };

    quiz.answers[q3.id] = {};
    quiz.results[q3.id] = {
      status: 'skipped',
      score: 0,
      feedback: 'Skipped',
      evaluatedBy: 'deterministic',
    };

    const created = createReviewCardsFromQuiz(quiz, [], baseTime);
    expect(created).toHaveLength(3);
    const qIds = created.map((c) => c.sourceQuestionId);
    expect(qIds).toContain(q0.id);
    expect(qIds).toContain(q1.id);
    expect(qIds).toContain(q3.id);
    expect(qIds).not.toContain(q2.id);

    // Deduplicate when run again with existing cards
    const updated = createReviewCardsFromQuiz(quiz, created, baseTime);
    expect(updated).toHaveLength(3);
    for (const c of updated) {
      const original = created.find((o) => o.sourceQuestionId === c.sourceQuestionId);
      expect(c.id).toBe(original?.id);
    }
  });

  it('generates offline flashcards for document and topic-only collections respecting count', () => {
    const docCol = createDemoCollection();
    const docCards = createDemoGeneratedFlashcards(docCol, 4, 'en');
    expect(docCards.length).toBeGreaterThan(0);
    expect(docCards.length).toBeLessThanOrEqual(4);
    for (const card of docCards) {
      expect(card.collectionId).toBe(docCol.id);
      expect(card.front.length).toBeGreaterThan(0);
      expect(card.back.length).toBeGreaterThan(0);
      expect(card.state).toBe('new');
    }

    const topicCol = {
      id: 'topic-only-1',
      title: 'Linear Algebra',
      studyPrompt: 'Eigenvalues and eigenvectors',
      createdAt: baseTime.toISOString(),
      updatedAt: baseTime.toISOString(),
      documents: [],
      topics: ['Eigenvalues', 'Determinants', 'Rank'],
    };
    const topicCards = createDemoGeneratedFlashcards(topicCol, 2, 'de');
    expect(topicCards).toHaveLength(2);
    expect(topicCards[0].collectionId).toBe('topic-only-1');
  });
});
