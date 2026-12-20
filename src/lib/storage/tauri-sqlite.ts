import type { LearningCollection } from '@/lib/schemas/document';
import type { QuizSession } from '@/lib/schemas/quiz';
import type { ImportConflictStrategy, ValidatedBackup } from './backup';
import type {
  DashboardStats,
  ImportSummary,
  LektioDataExport,
  StorageRepository,
} from './repository';
import {
  dbClearAllData,
  dbDeleteCollection,
  dbDeleteQuiz,
  dbExportAllData,
  dbGetCollection,
  dbGetDashboardStats,
  dbGetQuiz,
  dbImportData,
  dbListCollections,
  dbListQuizzes,
  dbListQuizzesByCollection,
  dbSaveCollection,
  dbSaveQuiz,
} from '@/lib/tauri/commands';

export const DATA_CHANGE_EVENT = 'lektio:data-change';

function notifyDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DATA_CHANGE_EVENT));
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

export const storageRepo: StorageRepository = new TauriSqliteRepository();
