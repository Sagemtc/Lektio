import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import type {
  GenerateQuizRequest,
  GradeAnswerRequest,
} from '@/lib/schemas/api';
import type { LearningCollection, ProcessedDocument } from '@/lib/schemas/document';
import type {
  FeynmanCheckRequest,
  FeynmanCheckResponse,
  GenerateFlashcardsRequest,
  GenerateStudyGuideRequest,
  ReviewCard,
  StudyGuide,
  TutorChatRequest,
  TutorChatResponse,
} from '@/lib/schemas/mastery';
import type {
  GradingResult,
  QuizQuestion,
  QuizSession,
} from '@/lib/schemas/quiz';
import type {
  ImportConflictStrategy,
  ValidatedBackup,
} from '@/lib/storage/backup';
import type {
  DashboardStats,
  ImportSummary,
  LektioDataExport,
} from '@/lib/storage/repository';
import {
  createDemoStudyGuide,
  demoEvaluateFeynman,
  demoSocraticTutorReply,
} from '@/lib/demo/mastery-demo';

export const GITHUB_ISSUES_URL = 'https://github.com/Sagemtc/Lektio/issues';
export const GITHUB_RELEASES_URL = 'https://github.com/Sagemtc/Lektio/releases';
export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  releaseNotes: string | null;
  assetName: string | null;
  downloadUrl: string | null;
  canAutoInstall: boolean;
  willRestart: boolean;
}

export interface DesktopAiAccountStatus {
  aiConfigured: boolean;
  keyHint: string | null;
  model: string;
  availableModels: string[];
}

export interface DocumentParseItemError {
  filename: string;
  error: string;
}

export interface DocumentParseResponse {
  documents: ProcessedDocument[];
  errors: DocumentParseItemError[];
}

export interface IncomingDocumentFile {
  filename: string;
  mimeType: string;
  bytes: number[];
}

export interface GenerateQuizResponse {
  generatedBy: 'gemini' | 'demo';
  model: string;
  language: string;
  insufficientMaterialNote: string | null;
  contextTruncated?: boolean;
  includedWords?: number;
  totalWords?: number;
  questions: QuizQuestion[];
}

export interface GradeAnswerResponse {
  result: GradingResult;
}

export interface ExportFileSummary {
  collections: number;
  quizzes: number;
}

const DEMO_AI_STATUS: DesktopAiAccountStatus = {
  aiConfigured: false,
  keyHint: null,
  model: 'gemini-3.5-flash-lite',
  availableModels: [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
  ],
};

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window
  );
}

function extractInvokeError(err: unknown): Error {
  if (err instanceof Error) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message: unknown }).message);
    return new Error(msg);
  }
  if (typeof err === 'string') {
    try {
      const parsed = JSON.parse(err) as { message?: string };
      if (parsed?.message) return new Error(parsed.message);
    } catch {
      // Fall through to raw string
    }
    return new Error(err);
  }
  return new Error('Unexpected desktop backend error.');
}

async function callCommand<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    throw extractInvokeError(err);
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await openUrl(url);
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function getAiAccountStatus(): Promise<DesktopAiAccountStatus> {
  if (!isTauriRuntime()) return DEMO_AI_STATUS;
  return callCommand<DesktopAiAccountStatus>('get_ai_account_status');
}

export async function connectGeminiKey(
  apiKey: string,
  model?: string
): Promise<DesktopAiAccountStatus> {
  if (!isTauriRuntime()) return DEMO_AI_STATUS;
  return callCommand<DesktopAiAccountStatus>('connect_gemini_key', {
    apiKey,
    model,
  });
}

export async function updateGeminiModel(
  model: string
): Promise<DesktopAiAccountStatus> {
  if (!isTauriRuntime()) return { ...DEMO_AI_STATUS, model };
  return callCommand<DesktopAiAccountStatus>('update_gemini_model', { model });
}

export async function disconnectGeminiKey(): Promise<DesktopAiAccountStatus> {
  if (!isTauriRuntime()) return DEMO_AI_STATUS;
  return callCommand<DesktopAiAccountStatus>('disconnect_gemini_key');
}

export async function pickAndParseDocuments(): Promise<DocumentParseResponse | null> {
  return callCommand<DocumentParseResponse | null>('pick_and_parse_documents');
}

export async function parseDocumentPaths(
  paths: string[]
): Promise<DocumentParseResponse> {
  return callCommand<DocumentParseResponse>('parse_document_paths', { paths });
}

export async function parseDocumentFiles(
  files: IncomingDocumentFile[]
): Promise<DocumentParseResponse> {
  return callCommand<DocumentParseResponse>('parse_document_files', { files });
}

export async function generateQuiz(
  request: GenerateQuizRequest
): Promise<GenerateQuizResponse> {
  return callCommand<GenerateQuizResponse>('generate_quiz', { request });
}

export async function gradeShortAnswer(
  request: GradeAnswerRequest
): Promise<GradeAnswerResponse> {
  return callCommand<GradeAnswerResponse>('grade_short_answer', { request });
}

export async function generateStudyGuide(
  request: GenerateStudyGuideRequest
): Promise<StudyGuide> {
  if (!isTauriRuntime()) {
    const pseudoCollection: LearningCollection = {
      id: request.collectionId,
      title: request.collectionTitle,
      studyPrompt: request.studyPrompt,
      teacherNotes: request.teacherNotes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      documents: request.documents,
      topics: request.focusTopics,
    };
    return createDemoStudyGuide(pseudoCollection, request.language);
  }
  return callCommand<StudyGuide>('generate_study_guide', { request });
}

export async function askSocraticTutor(
  request: TutorChatRequest
): Promise<TutorChatResponse> {
  if (!isTauriRuntime()) return demoSocraticTutorReply(request);
  return callCommand<TutorChatResponse>('ask_socratic_tutor', { request });
}

export async function evaluateFeynmanExplanation(
  request: FeynmanCheckRequest
): Promise<FeynmanCheckResponse> {
  if (!isTauriRuntime()) return demoEvaluateFeynman(request);
  return callCommand<FeynmanCheckResponse>('evaluate_feynman_explanation', {
    request,
  });
}

export async function generateFlashcards(
  request: GenerateFlashcardsRequest
): Promise<ReviewCard[]> {
  if (!isTauriRuntime()) {
    throw new Error(
      'AI flashcard generation is unavailable in browser preview mode.'
    );
  }
  return callCommand<ReviewCard[]>('generate_flashcards', { request });
}

export async function dbListCollections(): Promise<LearningCollection[]> {
  return callCommand<LearningCollection[]>('db_list_collections');
}

export async function dbGetCollection(
  id: string
): Promise<LearningCollection | null> {
  return callCommand<LearningCollection | null>('db_get_collection', { id });
}

export async function dbSaveCollection(
  collection: LearningCollection
): Promise<void> {
  return callCommand<void>('db_save_collection', { collection });
}

export async function dbDeleteCollection(id: string): Promise<void> {
  return callCommand<void>('db_delete_collection', { id });
}

export async function dbListQuizzes(): Promise<QuizSession[]> {
  return callCommand<QuizSession[]>('db_list_quizzes');
}

export async function dbListQuizzesByCollection(
  collectionId: string
): Promise<QuizSession[]> {
  return callCommand<QuizSession[]>('db_list_quizzes_by_collection', {
    collectionId,
  });
}

export async function dbGetQuiz(id: string): Promise<QuizSession | null> {
  return callCommand<QuizSession | null>('db_get_quiz', { id });
}

export async function dbSaveQuiz(quiz: QuizSession): Promise<void> {
  return callCommand<void>('db_save_quiz', { quiz });
}

export async function dbDeleteQuiz(id: string): Promise<void> {
  return callCommand<void>('db_delete_quiz', { id });
}

export async function dbListReviewCards(): Promise<ReviewCard[]> {
  return callCommand<ReviewCard[]>('db_list_review_cards');
}

export async function dbListReviewCardsByCollection(
  collectionId: string
): Promise<ReviewCard[]> {
  return callCommand<ReviewCard[]>('db_list_review_cards_by_collection', {
    collectionId,
  });
}

export async function dbListDueReviewCards(
  nowIso: string = new Date().toISOString()
): Promise<ReviewCard[]> {
  return callCommand<ReviewCard[]>('db_list_due_review_cards', { nowIso });
}

export async function dbSaveReviewCard(card: ReviewCard): Promise<void> {
  return callCommand<void>('db_save_review_card', { card });
}

export async function dbSaveReviewCardsBatch(cards: ReviewCard[]): Promise<void> {
  return callCommand<void>('db_save_review_cards_batch', { cards });
}

export async function dbDeleteReviewCard(id: string): Promise<void> {
  return callCommand<void>('db_delete_review_card', { id });
}

export async function dbGetStudyGuideByCollection(
  collectionId: string
): Promise<StudyGuide | null> {
  return callCommand<StudyGuide | null>('db_get_study_guide_by_collection', {
    collectionId,
  });
}

export async function dbSaveStudyGuide(guide: StudyGuide): Promise<void> {
  return callCommand<void>('db_save_study_guide', { guide });
}

export async function dbDeleteStudyGuide(id: string): Promise<void> {
  return callCommand<void>('db_delete_study_guide', { id });
}

export async function dbGetDashboardStats(): Promise<DashboardStats> {
  return callCommand<DashboardStats>('db_get_dashboard_stats');
}

export async function dbExportAllData(): Promise<LektioDataExport> {
  return callCommand<LektioDataExport>('db_export_all_data');
}

export async function dbExportBackupWithDialog(
  defaultFilename?: string
): Promise<ExportFileSummary | null> {
  return callCommand<ExportFileSummary | null>('db_export_backup_with_dialog', {
    defaultFilename,
  });
}

export async function dbImportData(
  payload: ValidatedBackup,
  strategy: ImportConflictStrategy
): Promise<ImportSummary> {
  return callCommand<ImportSummary>('db_import_data', { payload, strategy });
}

export async function dbClearAllData(): Promise<void> {
  return callCommand<void>('db_clear_all_data');
}

export async function getAppVersion(): Promise<string> {
  if (!isTauriRuntime()) return '2.1.1';
  return callCommand<string>('get_app_version');
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (!isTauriRuntime()) {
    return {
      currentVersion: '2.1.1',
      latestVersion: '2.0.0-preview',
      updateAvailable: false,
      releaseUrl: GITHUB_RELEASES_URL,
      releaseNotes: null,
      assetName: null,
      downloadUrl: null,
      canAutoInstall: false,
      willRestart: false,
    };
  }
  return callCommand<UpdateCheckResult>('check_for_updates');
}

export async function installUpdate(): Promise<void> {
  return callCommand<void>('install_update');
}
