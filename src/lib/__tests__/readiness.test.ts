import { describe, expect, it } from 'vitest';
import { createDemoStudyGuide } from '@/lib/demo/mastery-demo';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import { createNewReviewCard } from '@/lib/study/fsrs';
import {
  computeCollectionReadiness,
  computeGlobalStudyMetrics,
  studyGuideToMarkdown,
} from '@/lib/study/readiness';

describe('A+ Readiness & Study Guide export engine', () => {
  const now = new Date('2026-12-21T10:00:00.000Z');

  it('computes readiness, topic mastery, calibration, and next best action', () => {
    const col = createDemoCollection();
    col.examDate = '2026-12-28';

    const quiz = createDemoQuizSession({ collection: col, mode: 'exam' });
    quiz.status = 'completed';
    quiz.completedAt = now.toISOString();

    for (const [idx, q] of quiz.questions.entries()) {
      if (idx === 0) {
        quiz.answers[q.id] = { confidence: 'certain', errorTag: 'conceptual' };
        quiz.results[q.id] = {
          status: 'incorrect',
          score: 0,
          feedback: 'Missed',
          evaluatedBy: 'deterministic',
        };
      } else if (idx === 1) {
        quiz.answers[q.id] = { confidence: 'guess' };
        quiz.results[q.id] = {
          status: 'correct',
          score: 1,
          feedback: 'Lucky',
          evaluatedBy: 'deterministic',
        };
      } else {
        quiz.answers[q.id] = { confidence: 'certain' };
        quiz.results[q.id] = {
          status: 'correct',
          score: 1,
          feedback: 'Good',
          evaluatedBy: 'deterministic',
        };
      }
    }

    const dueCard = createNewReviewCard({
      collectionId: col.id,
      topic: 'Glycolysis',
      front: 'Q?',
      back: 'A',
      now: new Date(now.getTime() - 60_000),
    });

    const readiness = computeCollectionReadiness(col, [quiz], [dueCard], now);
    expect(readiness.readinessScore).toBeGreaterThan(0);
    expect(readiness.readinessScore).toBeLessThanOrEqual(100);
    expect(readiness.confidentMistakesCount).toBe(1);
    expect(readiness.luckyGuessesCount).toBe(1);
    expect(readiness.errorPatterns.conceptual).toBe(1);
    expect(readiness.dueCardsCount).toBe(1);
    expect(readiness.daysUntilExam).toBe(7);
    expect(readiness.nextBestAction.type).toBe('review_due');

    const global = computeGlobalStudyMetrics([col], [quiz], [dueCard], now);
    expect(global.streakDays).toBeGreaterThanOrEqual(1);
    expect(global.totalDueCards).toBe(1);
    expect(global.totalConfidentMistakes).toBe(1);
  });

  it('exports a StudyGuide cleanly to Markdown', () => {
    const col = createDemoCollection();
    const guide = createDemoStudyGuide(col, 'en');
    const md = studyGuideToMarkdown(guide);
    expect(md).toContain(`# ${guide.title}`);
    expect(md).toContain('## Glycolysis & Energy Balance');
    expect(md).toContain('## Quick Glossary');
  });
});
