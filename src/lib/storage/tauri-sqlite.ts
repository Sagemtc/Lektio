import type { LearningCollection } from '@/lib/schemas/document';
import type { ReviewCard, StudyGuide } from '@/lib/schemas/mastery';
import type { QuizSession } from '@/lib/schemas/quiz';
import {
  buildImportOperations,
  type ImportConflictStrategy,
  type ValidatedBackup,
} from './backup';
import type {
  DashboardStats,
  ImportSummary,
  LektioDataExport,
  StorageRepository,
  TopicStat,
} from './repository';
import {
  dbClearAllData,
  dbDeleteCollection,
  dbDeleteQuiz,
  dbDeleteReviewCard,
  dbDeleteStudyGuide,
  dbExportAllData,
  dbGetCollection,
  dbGetDashboardStats,
  dbGetQuiz,
  dbGetStudyGuideByCollection,
  dbImportData,
  dbListCollections,
  dbListDueReviewCards,
  dbListQuizzes,
  dbListQuizzesByCollection,
  dbListReviewCards,
  dbListReviewCardsByCollection,
  dbSaveCollection,
  dbSaveQuiz,
  dbSaveReviewCard,
  dbSaveReviewCardsBatch,
  dbSaveStudyGuide,
  isTauriRuntime,
} from '@/lib/tauri/commands';

export const DATA_CHANGE_EVENT = 'lektio:data-change';
const BROWSER_DB_KEY = 'lektio:browser-db:v1';

function notifyDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DATA_CHANGE_EVENT));
  }
}

interface BrowserDbState {
  collections: LearningCollection[];
  quizzes: QuizSession[];
  reviewCards: ReviewCard[];
  studyGuides: StudyGuide[];
}

function emptyBrowserDb(): BrowserDbState {
  return {
    collections: [],
    quizzes: [],
    reviewCards: [],
    studyGuides: [],
  };
}

function readBrowserDb(): BrowserDbState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return emptyBrowserDb();
  }
  try {
    const raw = window.localStorage.getItem(BROWSER_DB_KEY);
    if (!raw) return emptyBrowserDb();
    const parsed = JSON.parse(raw) as Partial<BrowserDbState>;
    return {
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
      reviewCards: Array.isArray(parsed.reviewCards) ? parsed.reviewCards : [],
      studyGuides: Array.isArray(parsed.studyGuides) ? parsed.studyGuides : [],
    };
  } catch {
    return emptyBrowserDb();
  }
}

function writeBrowserDb(state: BrowserDbState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(BROWSER_DB_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in preview mode
  }
}

function sortByUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function computeStatsFromQuizzes(quizzes: QuizSession[]): DashboardStats {
  const completed = quizzes.filter((q) => q.status === 'completed');
  const inProgress = quizzes.filter((q) => q.status === 'in_progress');
  let totalQuestionsAnswered = 0;
  let scoreSum = 0;
  const topicTotals = new Map<string, { score: number; total: number }>();

  for (const quiz of completed) {
    for (const q of quiz.questions) {
      const res = quiz.results[q.id];
      if (!res) continue;
      totalQuestionsAnswered++;
      scoreSum += res.score;
      const key = q.topic || 'General';
      const entry = topicTotals.get(key) ?? { score: 0, total: 0 };
      entry.score += res.score;
      entry.total += 1;
      topicTotals.set(key, entry);
    }
  }

  const stats: TopicStat[] = Array.from(topicTotals.entries()).map(
    ([topic, val]) => ({
      topic,
      correct: Math.round(val.score * 100) / 100,
      total: val.total,
      accuracy:
        val.total > 0 ? Math.round((val.score / val.total) * 100) : 0,
    })
  );

  return {
    completedQuizzes: completed.length,
    inProgressQuizzes: inProgress.length,
    totalQuestionsAnswered,
    overallAccuracy:
      totalQuestionsAnswered > 0
        ? Math.round((scoreSum / totalQuestionsAnswered) * 100)
        : 0,
    weakTopics: stats
      .filter((s) => s.accuracy < 70)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 6),
    strongTopics: stats
      .filter((s) => s.accuracy >= 75)
      .sort((a, b) => b.accuracy - a.accuracy)
      .slice(0, 6),
  };
}

class BrowserLocalStorageRepository implements StorageRepository {
  async listCollections(): Promise<LearningCollection[]> {
    return sortByUpdatedDesc(readBrowserDb().collections);
  }

  async getCollection(id: string): Promise<LearningCollection | undefined> {
    return readBrowserDb().collections.find((c) => c.id === id);
  }

  async saveCollection(collection: LearningCollection): Promise<void> {
    const db = readBrowserDb();
    const idx = db.collections.findIndex((c) => c.id === collection.id);
    if (idx >= 0) db.collections[idx] = collection;
    else db.collections.push(collection);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async deleteCollection(id: string): Promise<void> {
    const db = readBrowserDb();
    db.collections = db.collections.filter((c) => c.id !== id);
    db.quizzes = db.quizzes.filter((q) => q.collectionId !== id);
    db.reviewCards = db.reviewCards.filter((c) => c.collectionId !== id);
    db.studyGuides = db.studyGuides.filter((g) => g.collectionId !== id);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async listQuizzes(): Promise<QuizSession[]> {
    return sortByUpdatedDesc(readBrowserDb().quizzes);
  }

  async listQuizzesByCollection(collectionId: string): Promise<QuizSession[]> {
    return sortByUpdatedDesc(
      readBrowserDb().quizzes.filter((q) => q.collectionId === collectionId)
    );
  }

  async getQuiz(id: string): Promise<QuizSession | undefined> {
    return readBrowserDb().quizzes.find((q) => q.id === id);
  }

  async saveQuiz(quiz: QuizSession): Promise<void> {
    const db = readBrowserDb();
    const idx = db.quizzes.findIndex((q) => q.id === quiz.id);
    if (idx >= 0) db.quizzes[idx] = quiz;
    else db.quizzes.push(quiz);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async deleteQuiz(id: string): Promise<void> {
    const db = readBrowserDb();
    db.quizzes = db.quizzes.filter((q) => q.id !== id);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async listReviewCards(): Promise<ReviewCard[]> {
    return [...readBrowserDb().reviewCards].sort((a, b) =>
      a.dueAt.localeCompare(b.dueAt)
    );
  }

  async listReviewCardsByCollection(
    collectionId: string
  ): Promise<ReviewCard[]> {
    return readBrowserDb()
      .reviewCards.filter((c) => c.collectionId === collectionId)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }

  async listDueReviewCards(
    nowIso: string = new Date().toISOString()
  ): Promise<ReviewCard[]> {
    return readBrowserDb()
      .reviewCards.filter((c) => c.dueAt <= nowIso)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }

  async saveReviewCard(card: ReviewCard): Promise<void> {
    const db = readBrowserDb();
    const idx = db.reviewCards.findIndex((c) => c.id === card.id);
    if (idx >= 0) db.reviewCards[idx] = card;
    else db.reviewCards.push(card);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async saveReviewCardsBatch(cards: ReviewCard[]): Promise<void> {
    if (cards.length === 0) return;
    const db = readBrowserDb();
    for (const card of cards) {
      const idx = db.reviewCards.findIndex((c) => c.id === card.id);
      if (idx >= 0) db.reviewCards[idx] = card;
      else db.reviewCards.push(card);
    }
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async deleteReviewCard(id: string): Promise<void> {
    const db = readBrowserDb();
    db.reviewCards = db.reviewCards.filter((c) => c.id !== id);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async getStudyGuideByCollection(
    collectionId: string
  ): Promise<StudyGuide | undefined> {
    return readBrowserDb().studyGuides.find(
      (g) => g.collectionId === collectionId
    );
  }

  async saveStudyGuide(guide: StudyGuide): Promise<void> {
    const db = readBrowserDb();
    const idx = db.studyGuides.findIndex(
      (g) => g.id === guide.id || g.collectionId === guide.collectionId
    );
    if (idx >= 0) db.studyGuides[idx] = guide;
    else db.studyGuides.push(guide);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async deleteStudyGuide(id: string): Promise<void> {
    const db = readBrowserDb();
    db.studyGuides = db.studyGuides.filter((g) => g.id !== id);
    writeBrowserDb(db);
    notifyDataChanged();
  }

  async getDashboardStats(): Promise<DashboardStats> {
    return computeStatsFromQuizzes(readBrowserDb().quizzes);
  }

  async exportAllData(): Promise<LektioDataExport> {
    const db = readBrowserDb();
    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      app: 'Lektio',
      aiTransparencyNotice:
        'AI-generated quizzes and study guides are marked with generatedBy/aiGenerated fields.',
      collections: db.collections,
      quizzes: db.quizzes.map((q) => ({
        ...q,
        aiGenerated: q.generatedBy === 'gemini',
      })),
      reviewCards: db.reviewCards,
      studyGuides: db.studyGuides,
    };
  }

  async importData(
    payload: ValidatedBackup,
    strategy: ImportConflictStrategy
  ): Promise<ImportSummary> {
    const db = readBrowserDb();
    const ops = buildImportOperations(
      payload,
      new Set(db.collections.map((c) => c.id)),
      new Set(db.quizzes.map((q) => q.id)),
      strategy
    );

    for (const col of ops.collectionsToPut) {
      const idx = db.collections.findIndex((c) => c.id === col.id);
      if (idx >= 0) db.collections[idx] = col;
      else db.collections.push(col);
    }
    for (const quiz of ops.quizzesToPut) {
      const idx = db.quizzes.findIndex((q) => q.id === quiz.id);
      if (idx >= 0) db.quizzes[idx] = quiz;
      else db.quizzes.push(quiz);
    }
    for (const card of ops.reviewCardsToPut) {
      const idx = db.reviewCards.findIndex((c) => c.id === card.id);
      if (idx >= 0) {
        if (strategy !== 'skip') db.reviewCards[idx] = card;
      } else {
        db.reviewCards.push(card);
      }
    }
    for (const guide of ops.studyGuidesToPut) {
      const idx = db.studyGuides.findIndex(
        (g) => g.id === guide.id || g.collectionId === guide.collectionId
      );
      if (idx >= 0) {
        if (strategy !== 'skip') db.studyGuides[idx] = guide;
      } else {
        db.studyGuides.push(guide);
      }
    }

    writeBrowserDb(db);
    notifyDataChanged();

    return {
      collectionsAdded: ops.collectionsAdded,
      collectionsReplaced: ops.collectionsReplaced,
      collectionsSkipped: ops.collectionsSkipped,
      quizzesAdded: ops.quizzesAdded,
      quizzesReplaced: ops.quizzesReplaced,
      quizzesSkipped: ops.quizzesSkipped,
    };
  }

  async clearAllData(): Promise<void> {
    writeBrowserDb(emptyBrowserDb());
    notifyDataChanged();
  }
}

class TauriSqliteRepository implements StorageRepository {
  async listCollections(): Promise<LearningCollection[]> {
    return dbListCollections();
  }

  async getCollection(id: string): Promise<LearningCollection | undefined> {
    const col = await dbGetCollection(id);
    return col ?? undefined;
  }

  async saveCollection(collection: LearningCollection): Promise<void> {
    await dbSaveCollection(collection);
    notifyDataChanged();
  }

  async deleteCollection(id: string): Promise<void> {
    await dbDeleteCollection(id);
    notifyDataChanged();
  }

  async listQuizzes(): Promise<QuizSession[]> {
    return dbListQuizzes();
  }

  async listQuizzesByCollection(collectionId: string): Promise<QuizSession[]> {
    return dbListQuizzesByCollection(collectionId);
  }

  async getQuiz(id: string): Promise<QuizSession | undefined> {
    const quiz = await dbGetQuiz(id);
    return quiz ?? undefined;
  }

  async saveQuiz(quiz: QuizSession): Promise<void> {
    await dbSaveQuiz(quiz);
    notifyDataChanged();
  }

  async deleteQuiz(id: string): Promise<void> {
    await dbDeleteQuiz(id);
    notifyDataChanged();
  }

  async listReviewCards(): Promise<ReviewCard[]> {
    return dbListReviewCards();
  }

  async listReviewCardsByCollection(
    collectionId: string
  ): Promise<ReviewCard[]> {
    return dbListReviewCardsByCollection(collectionId);
  }

  async listDueReviewCards(nowIso?: string): Promise<ReviewCard[]> {
    return dbListDueReviewCards(nowIso);
  }

  async saveReviewCard(card: ReviewCard): Promise<void> {
    await dbSaveReviewCard(card);
    notifyDataChanged();
  }

  async saveReviewCardsBatch(cards: ReviewCard[]): Promise<void> {
    await dbSaveReviewCardsBatch(cards);
    notifyDataChanged();
  }

  async deleteReviewCard(id: string): Promise<void> {
    await dbDeleteReviewCard(id);
    notifyDataChanged();
  }

  async getStudyGuideByCollection(
    collectionId: string
  ): Promise<StudyGuide | undefined> {
    const guide = await dbGetStudyGuideByCollection(collectionId);
    return guide ?? undefined;
  }

  async saveStudyGuide(guide: StudyGuide): Promise<void> {
    await dbSaveStudyGuide(guide);
    notifyDataChanged();
  }

  async deleteStudyGuide(id: string): Promise<void> {
    await dbDeleteStudyGuide(id);
    notifyDataChanged();
  }

  async getDashboardStats(): Promise<DashboardStats> {
    return dbGetDashboardStats();
  }

  async exportAllData(): Promise<LektioDataExport> {
    return dbExportAllData();
  }

  async importData(
    payload: ValidatedBackup,
    strategy: ImportConflictStrategy
  ): Promise<ImportSummary> {
    const summary = await dbImportData(payload, strategy);
    notifyDataChanged();
    return summary;
  }

  async clearAllData(): Promise<void> {
    await dbClearAllData();
    notifyDataChanged();
  }
}

const tauriRepo = new TauriSqliteRepository();
const browserRepo = new BrowserLocalStorageRepository();

export const storageRepo: StorageRepository = new Proxy({} as StorageRepository, {
  get(_target, prop: keyof StorageRepository) {
    const target = isTauriRuntime() ? tauriRepo : browserRepo;
    const value = target[prop];
    return typeof value === 'function' ? value.bind(target) : value;
  },
});
