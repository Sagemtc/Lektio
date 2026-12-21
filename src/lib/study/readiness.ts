import type { LearningCollection } from '@/lib/schemas/document';
import type { ReviewCard, StudyGuide } from '@/lib/schemas/mastery';
import type { QuizSession } from '@/lib/schemas/quiz';
import { computeRetrievability } from './fsrs';

export type TopicStatus = 'mastered' | 'shaky' | 'weak' | 'untested';

export interface TopicMasteryItem {
  topic: string;
  accuracy: number;
  attempts: number;
  status: TopicStatus;
  dueCount: number;
}

export type NextBestActionType =
  | 'review_due'
  | 'drill_weak'
  | 'cover_untested'
  | 'take_exam'
  | 'generate_guide'
  | 'maintain';

export interface NextBestAction {
  type: NextBestActionType;
  label: string;
  detail: string;
  targetTopics?: string[];
}

export interface CollectionReadiness {
  readinessScore: number;
  masteryScore: number;
  coverageScore: number;
  retentionScore: number;
  examBonus: number;
  predictedGradeEn: string;
  predictedGradeDe: string;
  topicMastery: TopicMasteryItem[];
  untestedTopics: string[];
  confidentMistakesCount: number;
  luckyGuessesCount: number;
  calibrationScore: number;
  dueCardsCount: number;
  daysUntilExam: number | null;
  errorPatterns: {
    conceptual: number;
    memory: number;
    careless: number;
  };
  nextBestAction: NextBestAction;
}

export interface GlobalStudyMetrics {
  streakDays: number;
  totalDueCards: number;
  overallReadiness: number;
  totalConfidentMistakes: number;
  averageAccuracy: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function scoreToGrades(score: number): { en: string; de: string } {
  if (score >= 95) return { en: 'A+', de: '1.0' };
  if (score >= 90) return { en: 'A', de: '1.3' };
  if (score >= 85) return { en: 'A-', de: '1.7' };
  if (score >= 80) return { en: 'B+', de: '2.0' };
  if (score >= 75) return { en: 'B', de: '2.3' };
  if (score >= 70) return { en: 'B-', de: '2.7' };
  if (score >= 65) return { en: 'C+', de: '3.0' };
  if (score >= 60) return { en: 'C', de: '3.3' };
  if (score >= 50) return { en: 'D', de: '4.0' };
  return { en: 'F', de: '5.0' };
}

function computeDaysUntilExam(
  examDate: string | undefined,
  now: Date
): number | null {
  if (!examDate) return null;
  const target = new Date(examDate);
  if (Number.isNaN(target.getTime())) return null;
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfExam = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  return Math.round((startOfExam - startOfToday) / 86_400_000);
}

export function computeCollectionReadiness(
  collection: LearningCollection,
  quizzes: QuizSession[],
  cards: ReviewCard[],
  now: Date = new Date()
): CollectionReadiness {
  const nowIso = now.toISOString();
  const completed = quizzes.filter(
    (q) => q.collectionId === collection.id && q.status === 'completed'
  );
  const collectionCards = cards.filter((c) => c.collectionId === collection.id);

  // Collect topics from collection + quizzes + cards
  const topicSet = new Set<string>(
    collection.topics.map((t) => t.trim()).filter(Boolean)
  );
  const topicStats = new Map<string, { scoreSum: number; attempts: number }>();

  let totalQuestions = 0;
  let totalScoreSum = 0;
  let confidentMistakesCount = 0;
  let luckyGuessesCount = 0;
  let confidenceSamples = 0;
  let calibratedSamples = 0;
  let examCount = 0;
  let examScoreSum = 0;

  const errorPatterns = { conceptual: 0, memory: 0, careless: 0 };

  for (const quiz of completed) {
    let qScore = 0;
    let qTotal = 0;

    for (const q of quiz.questions) {
      const res = quiz.results[q.id];
      const ans = quiz.answers[q.id];
      const topic = q.topic?.trim() || 'General';
      topicSet.add(topic);

      if (!res) continue;

      qScore += res.score;
      qTotal += 1;
      totalScoreSum += res.score;
      totalQuestions += 1;

      const entry = topicStats.get(topic) ?? { scoreSum: 0, attempts: 0 };
      entry.scoreSum += res.score;
      entry.attempts += 1;
      topicStats.set(topic, entry);

      if (ans?.errorTag && res.status !== 'correct') {
        errorPatterns[ans.errorTag] += 1;
      }

      if (ans?.confidence) {
        confidenceSamples += 1;
        const isCorrect = res.status === 'correct';
        if (ans.confidence === 'certain' && !isCorrect) {
          confidentMistakesCount += 1;
        } else if (ans.confidence === 'guess' && isCorrect) {
          luckyGuessesCount += 1;
        } else if (
          (ans.confidence === 'certain' && isCorrect) ||
          (ans.confidence === 'guess' && !isCorrect) ||
          ans.confidence === 'unsure'
        ) {
          calibratedSamples += 1;
        }
      }
    }

    if (quiz.mode === 'exam' && qTotal > 0) {
      examCount += 1;
      examScoreSum += qScore / qTotal;
    }
  }

  // Due cards per topic
  const dueByTopic = new Map<string, number>();
  let dueCardsCount = 0;
  let retrievabilitySum = 0;
  let reviewedCardCount = 0;

  for (const card of collectionCards) {
    const t = card.topic?.trim() || 'General';
    if (card.dueAt <= nowIso) {
      dueCardsCount += 1;
      dueByTopic.set(t, (dueByTopic.get(t) ?? 0) + 1);
    }
    if (card.reps > 0 || card.lastReviewedAt) {
      retrievabilitySum += computeRetrievability(card, now);
      reviewedCardCount += 1;
    }
  }

  const topicMastery: TopicMasteryItem[] = Array.from(topicSet).map((topic) => {
    const stat = topicStats.get(topic);
    const attempts = stat?.attempts ?? 0;
    const accuracy =
      attempts > 0 ? Math.round(((stat?.scoreSum ?? 0) / attempts) * 100) : 0;

    let status: TopicStatus = 'untested';
    if (attempts > 0) {
      if (accuracy >= 80) status = 'mastered';
      else if (accuracy >= 60) status = 'shaky';
      else status = 'weak';
    }

    return {
      topic,
      accuracy,
      attempts,
      status,
      dueCount: dueByTopic.get(topic) ?? 0,
    };
  });

  const untestedTopics = topicMastery
    .filter((t) => t.status === 'untested')
    .map((t) => t.topic);
  const weakTopics = topicMastery
    .filter((t) => t.status === 'weak' || t.status === 'shaky')
    .sort((a, b) => a.accuracy - b.accuracy)
    .map((t) => t.topic);

  const masteryScore =
    totalQuestions > 0 ? Math.round((totalScoreSum / totalQuestions) * 100) : 0;
  const coverageScore =
    topicMastery.length > 0
      ? Math.round(
          ((topicMastery.length - untestedTopics.length) / topicMastery.length) *
            100
        )
      : 0;
  const retentionScore =
    reviewedCardCount > 0
      ? Math.round((retrievabilitySum / reviewedCardCount) * 100)
      : collectionCards.length > 0
        ? Math.max(
            0,
            100 - Math.round((dueCardsCount / collectionCards.length) * 100)
          )
        : masteryScore;
  const examBonus =
    examCount > 0 ? Math.round((examScoreSum / examCount) * 100) : 0;

  // Weighted A+ readiness composite (0–100)
  const readinessScore =
    completed.length === 0 && collectionCards.length === 0
      ? 0
      : clamp(
          Math.round(
            masteryScore * 0.45 +
              coverageScore * 0.2 +
              retentionScore * 0.2 +
              examBonus * 0.15
          ),
          0,
          100
        );

  const grades = scoreToGrades(readinessScore);
  const calibrationScore =
    confidenceSamples > 0
      ? Math.round((calibratedSamples / confidenceSamples) * 100)
      : totalQuestions > 0
        ? Math.min(100, masteryScore + 5)
        : 0;

  const daysUntilExam = computeDaysUntilExam(collection.examDate, now);

  let nextBestAction: NextBestAction;
  if (dueCardsCount > 0) {
    nextBestAction = {
      type: 'review_due',
      label: `Review ${dueCardsCount} due card${dueCardsCount === 1 ? '' : 's'}`,
      detail: 'Clear scheduled FSRS reviews to lock in long-term retention.',
    };
  } else if (weakTopics.length > 0) {
    nextBestAction = {
      type: 'drill_weak',
      label: `Drill weak topic: ${weakTopics[0]}`,
      detail: 'Run a focused practice quiz targeting your lowest-accuracy areas.',
      targetTopics: weakTopics.slice(0, 3),
    };
  } else if (untestedTopics.length > 0) {
    nextBestAction = {
      type: 'cover_untested',
      label: `Cover ${untestedTopics.length} untested topic${untestedTopics.length === 1 ? '' : 's'}`,
      detail: 'Expand your coverage score before simulating an exam.',
      targetTopics: untestedTopics.slice(0, 3),
    };
  } else if (completed.length > 0 && examCount === 0) {
    nextBestAction = {
      type: 'take_exam',
      label: 'Take a timed exam simulation',
      detail: 'Test recall under pressure to earn your exam readiness bonus.',
    };
  } else if (completed.length === 0) {
    nextBestAction = {
      type: 'generate_guide',
      label: 'Generate a study guide or first quiz',
      detail: 'Start building baseline mastery for this collection.',
    };
  } else {
    nextBestAction = {
      type: 'maintain',
      label: 'Maintain A+ mastery',
      detail: 'All topics look strong—keep doing short reviews before exam day.',
    };
  }

  return {
    readinessScore,
    masteryScore,
    coverageScore,
    retentionScore,
    examBonus,
    predictedGradeEn: grades.en,
    predictedGradeDe: grades.de,
    topicMastery,
    untestedTopics,
    confidentMistakesCount,
    luckyGuessesCount,
    calibrationScore,
    dueCardsCount,
    daysUntilExam,
    errorPatterns,
    nextBestAction,
  };
}

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeGlobalStudyMetrics(
  collections: LearningCollection[],
  quizzes: QuizSession[],
  cards: ReviewCard[],
  now: Date = new Date()
): GlobalStudyMetrics {
  const nowIso = now.toISOString();
  const totalDueCards = cards.filter((c) => c.dueAt <= nowIso).length;

  // Activity streak from completed quizzes and reviewed cards
  const activeDays = new Set<string>();
  for (const quiz of quizzes) {
    if (quiz.completedAt) activeDays.add(dayKey(new Date(quiz.completedAt)));
    else if (quiz.status === 'completed') activeDays.add(dayKey(new Date(quiz.updatedAt)));
  }
  for (const card of cards) {
    if (card.lastReviewedAt) activeDays.add(dayKey(new Date(card.lastReviewedAt)));
  }

  let streakDays = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!activeDays.has(dayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(dayKey(cursor))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  let totalConfidentMistakes = 0;
  let scoreSum = 0;
  let totalQuestions = 0;
  for (const quiz of quizzes) {
    if (quiz.status !== 'completed') continue;
    for (const q of quiz.questions) {
      const res = quiz.results[q.id];
      const ans = quiz.answers[q.id];
      if (!res) continue;
      scoreSum += res.score;
      totalQuestions += 1;
      if (ans?.confidence === 'certain' && res.status !== 'correct') {
        totalConfidentMistakes += 1;
      }
    }
  }

  const averageAccuracy =
    totalQuestions > 0 ? Math.round((scoreSum / totalQuestions) * 100) : 0;

  const overallReadiness =
    collections.length === 0
      ? 0
      : Math.round(
          collections
            .map((c) => computeCollectionReadiness(c, quizzes, cards, now).readinessScore)
            .reduce((acc, v) => acc + v, 0) / collections.length
        );

  return {
    streakDays,
    totalDueCards,
    overallReadiness,
    totalConfidentMistakes,
    averageAccuracy,
  };
}

export function studyGuideToMarkdown(guide: StudyGuide): string {
  const lines: string[] = [
    `# ${guide.title}`,
    '',
    guide.executiveSummary,
    '',
  ];

  for (const section of guide.sections) {
    lines.push(`## ${section.heading}`, '');
    if (section.keyPoints.length > 0) {
      lines.push('### Key Points');
      for (const kp of section.keyPoints) lines.push(`- ${kp}`);
      lines.push('');
    }
    if (section.formulasOrRules.length > 0) {
      lines.push('### Formulas & Rules');
      for (const f of section.formulasOrRules) lines.push(`- ${f}`);
      lines.push('');
    }
    if (section.commonPitfalls.length > 0) {
      lines.push('### Common Pitfalls');
      for (const p of section.commonPitfalls) lines.push(`- ${p}`);
      lines.push('');
    }
    if (section.source) {
      const pagePart = section.source.page ? `, p. ${section.source.page}` : '';
      lines.push(`*Source: ${section.source.filename}${pagePart}*`, '');
    }
  }

  if (guide.quickGlossary.length > 0) {
    lines.push('## Quick Glossary', '');
    for (const item of guide.quickGlossary) {
      lines.push(`- **${item.term}**: ${item.definition}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
