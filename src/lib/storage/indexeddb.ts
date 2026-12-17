import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { LearningCollection } from '@/lib/schemas/document';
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

interface LektioDB extends DBSchema {
  collections: {
    key: string;
    value: LearningCollection;
    indexes: { 'by-updated': string };
  };
  quizzes: {
    key: string;
    value: QuizSession;
    indexes: { 'by-collection': string; 'by-updated': string };
  };
}

const DB_NAME = 'lektio-study-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<LektioDB>> | null = null;

function getDb(): Promise<IDBPDatabase<LektioDB>> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('IndexedDB is only available in the browser.'));
  }
  if (!dbPromise) {
    dbPromise = openDB<LektioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('collections')) {
          const colStore = db.createObjectStore('collections', {
            keyPath: 'id',
          });
          colStore.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('quizzes')) {
          const quizStore = db.createObjectStore('quizzes', {
            keyPath: 'id',
          });
          quizStore.createIndex('by-collection', 'collectionId');
          quizStore.createIndex('by-updated', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
}

class IndexedDBRepository implements StorageRepository {
  async listCollections(): Promise<LearningCollection[]> {
    const db = await getDb();
    const items = await db.getAll('collections');
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getCollection(id: string): Promise<LearningCollection | undefined> {
    const db = await getDb();
    return db.get('collections', id);
  }

  async saveCollection(collection: LearningCollection): Promise<void> {
    const db = await getDb();
    await db.put('collections', collection);
  }

  async deleteCollection(id: string): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(['collections', 'quizzes'], 'readwrite');
    await tx.objectStore('collections').delete(id);
    const quizIndex = tx.objectStore('quizzes').index('by-collection');
    const keys = await quizIndex.getAllKeys(id);
    for (const key of keys) {
      await tx.objectStore('quizzes').delete(key);
    }
    await tx.done;
  }

  async listQuizzes(): Promise<QuizSession[]> {
    const db = await getDb();
    const items = await db.getAll('quizzes');
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async listQuizzesByCollection(collectionId: string): Promise<QuizSession[]> {
    const db = await getDb();
    const items = await db.getAllFromIndex(
      'quizzes',
      'by-collection',
      collectionId
    );
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getQuiz(id: string): Promise<QuizSession | undefined> {
    const db = await getDb();
    return db.get('quizzes', id);
  }

  async saveQuiz(quiz: QuizSession): Promise<void> {
    const db = await getDb();
    await db.put('quizzes', quiz);
  }

  async deleteQuiz(id: string): Promise<void> {
    const db = await getDb();
    await db.delete('quizzes', id);
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const quizzes = await this.listQuizzes();
    const completed = quizzes.filter((q) => q.status === 'completed');
    const inProgress = quizzes.filter((q) => q.status === 'in_progress');

    let totalAnswered = 0;
    let totalScore = 0;
    const topicMap = new Map<string, { scoreSum: number; total: number }>();

    for (const quiz of completed) {
      for (const q of quiz.questions) {
        const res = quiz.results[q.id];
        if (!res) continue;
        totalAnswered++;
        totalScore += res.score;

        const topicKey = q.topic || 'General';
        const prev = topicMap.get(topicKey) ?? { scoreSum: 0, total: 0 };
        prev.scoreSum += res.score;
        prev.total += 1;
        topicMap.set(topicKey, prev);
      }
    }

    const topicStats: TopicStat[] = Array.from(topicMap.entries()).map(
      ([topic, data]) => ({
        topic,
        correct: Math.round(data.scoreSum * 10) / 10,
        total: data.total,
        accuracy: Math.round((data.scoreSum / data.total) * 100),
      })
    );

    const weakTopics = topicStats
      .filter((t) => t.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);
    const strongTopics = topicStats
      .filter((t) => t.accuracy >= 75)
      .sort((a, b) => b.accuracy - a.accuracy);

    return {
      completedQuizzes: completed.length,
      inProgressQuizzes: inProgress.length,
      totalQuestionsAnswered: totalAnswered,
      overallAccuracy:
        totalAnswered > 0 ? Math.round((totalScore / totalAnswered) * 100) : 0,
      weakTopics,
      strongTopics,
    };
  }

  async exportAllData(): Promise<LektioDataExport> {
    const [collections, quizzes] = await Promise.all([
      this.listCollections(),
      this.listQuizzes(),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      app: 'Lektio',
      aiTransparencyNotice:
        'Quizzes with aiGenerated=true were generated using Google Gemini (EU AI Act Art. 50 machine-readable metadata).',
      collections,
      quizzes: quizzes.map((q) => ({
        ...q,
        aiGenerated: q.generatedBy === 'gemini',
      })),
    };
  }

  async importData(
    payload: ValidatedBackup,
    strategy: ImportConflictStrategy
  ): Promise<ImportSummary> {
    const db = await getDb();
    const tx = db.transaction(['collections', 'quizzes'], 'readwrite');
    const [existingColKeys, existingQuizKeys] = await Promise.all([
      tx.objectStore('collections').getAllKeys(),
      tx.objectStore('quizzes').getAllKeys(),
    ]);

    const ops = buildImportOperations(
      payload,
      new Set(existingColKeys.map(String)),
      new Set(existingQuizKeys.map(String)),
      strategy
    );

    const colStore = tx.objectStore('collections');
    for (const col of ops.collectionsToPut) {
      await colStore.put(col);
    }

    const quizStore = tx.objectStore('quizzes');
    for (const quiz of ops.quizzesToPut) {
      await quizStore.put(quiz);
    }

    await tx.done;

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
    const db = await getDb();
    const tx = db.transaction(['collections', 'quizzes'], 'readwrite');
    await tx.objectStore('collections').clear();
    await tx.objectStore('quizzes').clear();
    await tx.done;
  }
}

export const storageRepo: StorageRepository = new IndexedDBRepository();
