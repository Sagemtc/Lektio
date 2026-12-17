import type { LearningCollection } from '@/lib/schemas/document';
import type { QuizSession } from '@/lib/schemas/quiz';
import type { ImportConflictStrategy, ValidatedBackup } from './backup';

export interface TopicStat {
  topic: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface DashboardStats {
  completedQuizzes: number;
  inProgressQuizzes: number;
  totalQuestionsAnswered: number;
  overallAccuracy: number;
  weakTopics: TopicStat[];
  strongTopics: TopicStat[];
}

export interface LektioDataExport {
  exportedAt: string;
  schemaVersion: 1;
  app: 'Lektio';
  aiTransparencyNotice: string;
  collections: LearningCollection[];
  quizzes: Array<QuizSession & { aiGenerated: boolean }>;
}

export interface ImportSummary {
  collectionsAdded: number;
  collectionsReplaced: number;
  collectionsSkipped: number;
  quizzesAdded: number;
  quizzesReplaced: number;
  quizzesSkipped: number;
}

export interface StorageRepository {
  listCollections(): Promise<LearningCollection[]>;
  getCollection(id: string): Promise<LearningCollection | undefined>;
  saveCollection(collection: LearningCollection): Promise<void>;
  deleteCollection(id: string): Promise<void>;

  listQuizzes(): Promise<QuizSession[]>;
  listQuizzesByCollection(collectionId: string): Promise<QuizSession[]>;
  getQuiz(id: string): Promise<QuizSession | undefined>;
  saveQuiz(quiz: QuizSession): Promise<void>;
  deleteQuiz(id: string): Promise<void>;

  getDashboardStats(): Promise<DashboardStats>;
  exportAllData(): Promise<LektioDataExport>;
  importData(
    payload: ValidatedBackup,
    strategy: ImportConflictStrategy
  ): Promise<ImportSummary>;
  clearAllData(): Promise<void>;
}
