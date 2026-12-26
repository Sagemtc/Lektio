import { z } from 'zod';
import {
  LearningCollectionSchema,
  type LearningCollection,
} from '@/lib/schemas/document';
import {
  ReviewCardSchema,
  StudyGuideSchema,
  type ReviewCard,
  type StudyGuide,
} from '@/lib/schemas/mastery';
import { QuizSessionSchema, type QuizSession } from '@/lib/schemas/quiz';

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024; // 25 MB

export const ExportedQuizSessionSchema = QuizSessionSchema.extend({
  aiGenerated: z.boolean().optional(),
});

export const LektioDataExportSchema = z.object({
  exportedAt: z.string().optional(),
  schemaVersion: z.literal(1),
  app: z.literal('Lektio'),
  aiTransparencyNotice: z.string().optional(),
  collections: z.array(LearningCollectionSchema),
  quizzes: z.array(ExportedQuizSessionSchema),
  reviewCards: z.array(ReviewCardSchema).optional(),
  studyGuides: z.array(StudyGuideSchema).optional(),
});

export type ValidatedBackup = z.infer<typeof LektioDataExportSchema>;

export type ImportConflictStrategy = 'skip' | 'copy' | 'replace';

export type BackupParseResult =
  | { ok: true; data: ValidatedBackup }
  | {
      ok: false;
      reason: 'invalid_json' | 'unsupported_version' | 'invalid_schema';
      details?: string;
    };

export interface ImportConflictAnalysis {
  totalCollections: number;
  totalQuizzes: number;
  totalReviewCards: number;
  totalStudyGuides: number;
  newCollections: number;
  newQuizzes: number;
  conflictingCollections: number;
  conflictingQuizzes: number;
  conflictingReviewCards: number;
  conflictingStudyGuides: number;
  hasConflicts: boolean;
}

export interface ImportOperations {
  collectionsToPut: LearningCollection[];
  quizzesToPut: QuizSession[];
  reviewCardsToPut: ReviewCard[];
  studyGuidesToPut: StudyGuide[];
  collectionsAdded: number;
  collectionsReplaced: number;
  collectionsSkipped: number;
  quizzesAdded: number;
  quizzesReplaced: number;
  quizzesSkipped: number;
}

export function parseBackupJson(rawText: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }

  if (
    raw &&
    typeof raw === 'object' &&
    'schemaVersion' in raw &&
    (raw as { schemaVersion: unknown }).schemaVersion !== 1
  ) {
    return { ok: false, reason: 'unsupported_version' };
  }

  const parsed = LektioDataExportSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      reason: 'invalid_schema',
      details: parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; '),
    };
  }

  return { ok: true, data: parsed.data };
}

export function analyzeImportConflicts(
  incoming: ValidatedBackup,
  existingCollectionIds: Set<string>,
  existingQuizIds: Set<string>,
  existingReviewCardIds: Set<string> = new Set(),
  existingStudyGuideCollectionIds: Set<string> = new Set()
): ImportConflictAnalysis {
  let conflictingCollections = 0;
  for (const col of incoming.collections) {
    if (existingCollectionIds.has(col.id)) conflictingCollections++;
  }

  let conflictingQuizzes = 0;
  for (const quiz of incoming.quizzes) {
    if (existingQuizIds.has(quiz.id)) conflictingQuizzes++;
  }

  const incomingCards = incoming.reviewCards ?? [];
  let conflictingReviewCards = 0;
  for (const card of incomingCards) {
    if (existingReviewCardIds.has(card.id)) conflictingReviewCards++;
  }

  const incomingGuides = incoming.studyGuides ?? [];
  let conflictingStudyGuides = 0;
  for (const guide of incomingGuides) {
    if (existingStudyGuideCollectionIds.has(guide.collectionId)) {
      conflictingStudyGuides++;
    }
  }

  return {
    totalCollections: incoming.collections.length,
    totalQuizzes: incoming.quizzes.length,
    totalReviewCards: incomingCards.length,
    totalStudyGuides: incomingGuides.length,
    newCollections: incoming.collections.length - conflictingCollections,
    newQuizzes: incoming.quizzes.length - conflictingQuizzes,
    conflictingCollections,
    conflictingQuizzes,
    conflictingReviewCards,
    conflictingStudyGuides,
    hasConflicts:
      conflictingCollections > 0 ||
      conflictingQuizzes > 0 ||
      conflictingReviewCards > 0 ||
      conflictingStudyGuides > 0,
  };
}

function stripExportMetadata(
  quiz: z.infer<typeof ExportedQuizSessionSchema>
): QuizSession {
  const { aiGenerated: _ignored, ...rest } = quiz;
  void _ignored;
  return rest;
}

export function buildImportOperations(
  incoming: ValidatedBackup,
  existingCollectionIds: Set<string>,
  existingQuizIds: Set<string>,
  strategy: ImportConflictStrategy
): ImportOperations {
  const collectionsToPut: LearningCollection[] = [];
  const quizzesToPut: QuizSession[] = [];
  const reviewCardsToPut: ReviewCard[] = [];
  const studyGuidesToPut: StudyGuide[] = [];
  let collectionsAdded = 0;
  let collectionsReplaced = 0;
  let collectionsSkipped = 0;
  let quizzesAdded = 0;
  let quizzesReplaced = 0;
  let quizzesSkipped = 0;

  const remappedCollectionIds = new Map<string, string>();
  const seenCollectionIds = new Set(existingCollectionIds);
  const seenQuizIds = new Set(existingQuizIds);

  for (const col of incoming.collections) {
    const exists = seenCollectionIds.has(col.id);
    if (!exists) {
      collectionsToPut.push(col);
      seenCollectionIds.add(col.id);
      collectionsAdded++;
    } else if (strategy === 'skip') {
      collectionsSkipped++;
    } else if (strategy === 'replace') {
      collectionsToPut.push(col);
      collectionsReplaced++;
    } else {
      const nextId = crypto.randomUUID();
      remappedCollectionIds.set(col.id, nextId);
      collectionsToPut.push({ ...col, id: nextId });
      seenCollectionIds.add(nextId);
      collectionsAdded++;
    }
  }

  for (const rawQuiz of incoming.quizzes) {
    const cleanQuiz = stripExportMetadata(rawQuiz);
    const exists = seenQuizIds.has(cleanQuiz.id);

    if (strategy === 'skip') {
      if (exists) {
        quizzesSkipped++;
        continue;
      }
      quizzesToPut.push(cleanQuiz);
      seenQuizIds.add(cleanQuiz.id);
      quizzesAdded++;
      continue;
    }

    if (strategy === 'replace') {
      quizzesToPut.push(cleanQuiz);
      if (exists) {
        quizzesReplaced++;
      } else {
        seenQuizIds.add(cleanQuiz.id);
        quizzesAdded++;
      }
      continue;
    }

    // strategy === 'copy'
    const mappedCollectionId =
      remappedCollectionIds.get(cleanQuiz.collectionId) ?? cleanQuiz.collectionId;
    const nextQuizId = exists ? crypto.randomUUID() : cleanQuiz.id;
    quizzesToPut.push({
      ...cleanQuiz,
      id: nextQuizId,
      collectionId: mappedCollectionId,
    });
    seenQuizIds.add(nextQuizId);
    quizzesAdded++;
  }

  for (const card of incoming.reviewCards ?? []) {
    if (strategy === 'copy') {
      const mappedCollectionId =
        remappedCollectionIds.get(card.collectionId) ?? card.collectionId;
      const nextCardId =
        remappedCollectionIds.has(card.collectionId)
          ? crypto.randomUUID()
          : card.id;
      reviewCardsToPut.push({
        ...card,
        id: nextCardId,
        collectionId: mappedCollectionId,
      });
    } else {
      reviewCardsToPut.push(card);
    }
  }

  for (const guide of incoming.studyGuides ?? []) {
    if (strategy === 'copy') {
      const mappedCollectionId =
        remappedCollectionIds.get(guide.collectionId) ?? guide.collectionId;
      // Do not overwrite an existing study guide when its collection was not remapped.
      if (
        !remappedCollectionIds.has(guide.collectionId) &&
        existingCollectionIds.has(guide.collectionId)
      ) {
        continue;
      }
      const nextGuideId =
        remappedCollectionIds.has(guide.collectionId)
          ? crypto.randomUUID()
          : guide.id;
      studyGuidesToPut.push({
        ...guide,
        id: nextGuideId,
        collectionId: mappedCollectionId,
      });
    } else {
      studyGuidesToPut.push(guide);
    }
  }

  return {
    collectionsToPut,
    quizzesToPut,
    reviewCardsToPut,
    studyGuidesToPut,
    collectionsAdded,
    collectionsReplaced,
    collectionsSkipped,
    quizzesAdded,
    quizzesReplaced,
    quizzesSkipped,
  };
}
