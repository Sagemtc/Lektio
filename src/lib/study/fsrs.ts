import type { SourceReference, QuizQuestion, QuizSession } from '@/lib/schemas/quiz';
import type { CardState, ReviewCard } from '@/lib/schemas/mastery';

export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

const MS_PER_DAY = 86_400_000;
const MIN_STABILITY = 0.007; // ~10 minutes
const MAX_STABILITY = 3650; // 10 years

const DEFAULT_STABILITY: Record<FsrsRating, number> = {
  1: 0.007, // ~10 min
  2: 0.5, // 12h
  3: 1.0, // 1d
  4: 4.0, // 4d
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export interface CreateReviewCardParams {
  collectionId: string;
  topic: string;
  front: string;
  back: string;
  source?: SourceReference;
  sourceQuestionId?: string;
  now?: Date | string;
}

function toDate(now?: Date | string): Date {
  if (!now) return new Date();
  return now instanceof Date ? now : new Date(now);
}

export function createNewReviewCard(
  params: CreateReviewCardParams
): ReviewCard {
  const nowDate = toDate(params.now);
  const nowIso = nowDate.toISOString();

  return {
    id: crypto.randomUUID(),
    collectionId: params.collectionId,
    topic: params.topic.trim() || 'General',
    front: params.front.trim(),
    back: params.back.trim(),
    source: params.source,
    sourceQuestionId: params.sourceQuestionId,
    stability: 0.4,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * FSRS-inspired retrievability curve: R(t, S) = (1 + t / (9 * S))^(-1)
 * At t = S days, retrievability equals 0.90 (90%).
 */
export function computeRetrievability(
  card: ReviewCard,
  now?: Date | string
): number {
  if (card.reps === 0 && card.state === 'new') return 0;
  if (!card.lastReviewedAt) return 0.5;

  const nowMs = toDate(now).getTime();
  const lastMs = new Date(card.lastReviewedAt).getTime();
  if (!Number.isFinite(lastMs)) return 0.5;

  const elapsedDays = Math.max(0, (nowMs - lastMs) / MS_PER_DAY);
  const stability = Math.max(MIN_STABILITY, card.stability);
  return clamp(Math.pow(1 + elapsedDays / (9 * stability), -1), 0, 1);
}

function nextDifficulty(difficulty: number, rating: FsrsRating): number {
  // Slight mean-reversion toward 5.0 while shifting based on rating
  const delta = -(rating - 3) * 0.65;
  const updated = difficulty + delta;
  return roundTo(clamp(updated * 0.92 + 5.0 * 0.08, 1.0, 10.0), 2);
}

function computeNextStabilityAndState(
  card: ReviewCard,
  rating: FsrsRating,
  elapsedDays: number
): { stability: number; state: CardState; lapses: number; reps: number; intervalDays: number } {
  const diff = card.difficulty;
  const currentS = Math.max(MIN_STABILITY, card.stability);

  if (card.state === 'new' || card.reps === 0) {
    const initS = DEFAULT_STABILITY[rating];
    const state: CardState = rating === 1 ? 'learning' : rating === 2 ? 'learning' : 'review';
    const lapses = rating === 1 ? card.lapses + 1 : card.lapses;
    const reps = rating === 1 ? 0 : 1;
    return {
      stability: roundTo(initS, 4),
      state,
      lapses,
      reps,
      intervalDays: initS,
    };
  }

  if (rating === 1) {
    // Lapse -> relearning with short interval
    const reducedS = clamp(currentS * 0.25, MIN_STABILITY, 1.0);
    return {
      stability: roundTo(Math.min(MIN_STABILITY, reducedS), 4),
      state: 'relearning',
      lapses: card.lapses + 1,
      reps: card.reps,
      intervalDays: MIN_STABILITY, // ~10 minutes
    };
  }

  const r = clamp(Math.pow(1 + Math.max(0, elapsedDays) / (9 * currentS), -1), 0.1, 1);
  // Difficulty factor: easier cards grow faster
  const difficultyFactor = Math.max(0.5, (11 - diff) / 6);
  const retrievabilityBonus = 1 + (1 - r) * 0.9;

  let multiplier = 1.0;
  let state: CardState = 'review';

  if (rating === 2) {
    multiplier = Math.max(1.15, 1.25 * difficultyFactor);
    state = card.state === 'learning' || card.state === 'relearning' ? 'learning' : 'review';
  } else if (rating === 3) {
    multiplier = Math.max(1.6, 2.1 * difficultyFactor * retrievabilityBonus);
    state = 'review';
  } else {
    multiplier = Math.max(2.3, 3.0 * difficultyFactor * retrievabilityBonus);
    state = 'review';
  }

  const nextS = clamp(currentS * multiplier, 0.25, MAX_STABILITY);
  const intervalDays =
    rating === 2
      ? clamp(Math.max(0.5, currentS * 1.2), 0.5, MAX_STABILITY)
      : nextS;

  return {
    stability: roundTo(nextS, 4),
    state,
    lapses: card.lapses,
    reps: card.reps + 1,
    intervalDays: roundTo(intervalDays, 4),
  };
}

export function scheduleReviewCard(
  card: ReviewCard,
  rating: FsrsRating,
  now?: Date | string
): ReviewCard {
  const nowDate = toDate(now);
  const nowMs = nowDate.getTime();
  const elapsedDays = card.lastReviewedAt
    ? Math.max(0, (nowMs - new Date(card.lastReviewedAt).getTime()) / MS_PER_DAY)
    : 0;

  const { stability, state, lapses, reps, intervalDays } =
    computeNextStabilityAndState(card, rating, elapsedDays);

  const dueAt = new Date(nowMs + intervalDays * MS_PER_DAY).toISOString();
  const nowIso = nowDate.toISOString();

  return {
    ...card,
    stability,
    difficulty: nextDifficulty(card.difficulty, rating),
    reps,
    lapses,
    state,
    dueAt,
    lastReviewedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function previewIntervals(
  card: ReviewCard,
  now?: Date | string
): Record<FsrsRating, number> {
  const nowDate = toDate(now);
  const nowMs = nowDate.getTime();
  const elapsedDays = card.lastReviewedAt
    ? Math.max(0, (nowMs - new Date(card.lastReviewedAt).getTime()) / MS_PER_DAY)
    : 0;

  const ratings: FsrsRating[] = [1, 2, 3, 4];
  const result = {} as Record<FsrsRating, number>;

  for (const r of ratings) {
    result[r] = computeNextStabilityAndState(card, r, elapsedDays).intervalDays;
  }

  return result;
}

export function formatIntervalLabel(
  days: number,
  locale: 'en' | 'de' = 'en'
): string {
  const isDe = locale === 'de';
  if (days <= 0.01) {
    return isDe ? '<10 Min.' : '<10m';
  }
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return isDe ? `${hours} Std.` : `${hours}h`;
  }
  if (days < 14) {
    const d = Math.round(days);
    return isDe ? `${d} T.` : `${d}d`;
  }
  if (days < 30) {
    const w = Math.max(2, Math.round(days / 7));
    return isDe ? `${w} Wo.` : `${w}w`;
  }
  const months = Math.max(1, Math.round(days / 30));
  return isDe ? `${months} Mo.` : `${months}mo`;
}

function buildBackForQuestion(q: QuizQuestion): string {
  const parts: string[] = [];

  if (q.type === 'matching' && q.matchingPairs.length > 0) {
    parts.push(
      q.matchingPairs.map((p) => `- **${p.left}** → ${p.right}`).join('\n')
    );
  } else if (q.type === 'ordering' && q.orderingItems.length > 0) {
    parts.push(
      q.orderingItems.map((item, idx) => `${idx + 1}. ${item}`).join('\n')
    );
  } else if (q.correctAnswer.length > 0) {
    parts.push(`**${q.correctAnswer.join(', ')}**`);
  }

  if (q.explanation.trim()) {
    parts.push(q.explanation.trim());
  }

  if (q.misconceptionNote.trim()) {
    parts.push(`> *Watch out:* ${q.misconceptionNote.trim()}`);
  }

  return parts.join('\n\n') || 'Review your source notes for this topic.';
}

/**
 * Generates or updates FSRS review cards from a quiz session.
 * Captures missed, partial, skipped, `guess` answers, and confident mistakes.
 * Deduplicates by `sourceQuestionId`.
 */
export function createReviewCardsFromQuiz(
  quiz: QuizSession,
  existingCards: ReviewCard[],
  now?: Date | string
): ReviewCard[] {
  const nowDate = toDate(now);
  const nowIso = nowDate.toISOString();
  const byQuestionId = new Map<string, ReviewCard>();

  for (const card of existingCards) {
    if (card.sourceQuestionId && card.collectionId === quiz.collectionId) {
      byQuestionId.set(card.sourceQuestionId, card);
    }
  }

  const output: ReviewCard[] = [];

  for (const q of quiz.questions) {
    const res = quiz.results[q.id];
    const ans = quiz.answers[q.id];
    if (!res) continue;

    const isMissedOrPartial =
      res.status === 'incorrect' ||
      res.status === 'partial' ||
      res.status === 'skipped';
    const isGuess = ans?.confidence === 'guess';
    const isConfidentMistake =
      ans?.confidence === 'certain' && res.status !== 'correct';

    if (!isMissedOrPartial && !isGuess && !isConfidentMistake) continue;

    const existing = byQuestionId.get(q.id);
    if (existing) {
      // Gently reschedule existing card so it comes back soon
      const rating: FsrsRating = isConfidentMistake || res.status === 'incorrect' ? 1 : 2;
      const rescheduled = scheduleReviewCard(existing, rating, nowDate);
      output.push({
        ...rescheduled,
        dueAt: rating === 1 ? nowIso : rescheduled.dueAt,
      });
    } else {
      const card = createNewReviewCard({
        collectionId: quiz.collectionId,
        topic: q.topic || 'General',
        front: q.question,
        back: buildBackForQuestion(q),
        source: q.source,
        sourceQuestionId: q.id,
        now: nowDate,
      });
      output.push(
        isConfidentMistake
          ? { ...card, difficulty: 6.5, state: 'learning' }
          : card
      );
    }
  }

  return output;
}
