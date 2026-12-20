import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import type {
  GenerateQuizRequest,
  GradeAnswerRequest,
} from '@/lib/schemas/api';
import type { LearningCollection, ProcessedDocument } from '@/lib/schemas/document';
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
  questions: QuizQuestion[];
}

export interface GradeAnswerResponse {
  result: GradingResult;
}

export interface ExportFileSummary {
  collections: number;
  quizzes: number;
}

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
  return callCommand<DesktopAiAccountStatus>('get_ai_account_status');
}

export async function connectGeminiKey(
  apiKey: string,
  model?: string
): Promise<DesktopAiAccountStatus> {
  return callCommand<DesktopAiAccountStatus>('connect_gemini_key', {
    apiKey,
    model,
  });
}

export async function updateGeminiModel(
  model: string
): Promise<DesktopAiAccountStatus> {
  return callCommand<DesktopAiAccountStatus>('update_gemini_model', { model });
}

export async function disconnectGeminiKey(): Promise<DesktopAiAccountStatus> {
  return callCommand<DesktopAiAccountStatus>('disconnect_gemini_key');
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

export async function dbGetDashboardStats(): Promise<DashboardStats> {
  return callCommand<DashboardStats>('db_get_dashboard_stats');
}

export async function dbExportAllData(): Promise<LektioDataExport> {
  return callCommand<LektioDataExport>('db_export_all_data');
}

export async function dbExportBackupToPath(
  path: string
): Promise<ExportFileSummary> {
  return callCommand<ExportFileSummary>('db_export_backup_to_path', { path });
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
  return callCommand<string>('get_app_version');
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  return callCommand<UpdateCheckResult>('check_for_updates');
}

export async function installUpdate(
  downloadUrl: string,
  assetName: string
): Promise<void> {
  return callCommand<void>('install_update', { downloadUrl, assetName });
}
