import type { QuizLanguagePreference } from '@/lib/i18n/types';
import type { ProcessedDocument } from '@/lib/schemas/document';
import type {
  QuestionType,
  QuizDifficultyConfig,
  QuizMode,
} from '@/lib/schemas/quiz';

export const ALL_QUESTION_TYPES: QuestionType[] = [
  'single_choice',
  'multiple_select',
  'true_false',
  'short_answer',
  'fill_in_blank',
  'matching',
  'ordering',
];

export const SESSION_DRAFT_STORAGE_KEY = 'lektio:new-session-draft:v1';

export interface NewSessionDraft {
  sourceMode: 'documents' | 'topic';
  collectionId: string | null;
  loadedFromCollectionId: string | null;
  collectionTitle: string;
  documents: ProcessedDocument[];
  selectedDocIds: string[];
  studyPrompt: string;
  teacherNotes: string;
  questionCount: number;
  difficulty: QuizDifficultyConfig;
  mode: QuizMode;
  timeLimitMinutes: number | null;
  smartMix: boolean;
  questionTypes: QuestionType[];
  focusTopics: string[];
  customFocus: string;
  customQuizLanguage: QuizLanguagePreference | null;
}

export function createDefaultSessionDraft(): NewSessionDraft {
  return {
    sourceMode: 'documents',
    collectionId: null,
    loadedFromCollectionId: null,
    collectionTitle: '',
    documents: [],
    selectedDocIds: [],
    studyPrompt: '',
    teacherNotes: '',
    questionCount: 8,
    difficulty: 'mixed',
    mode: 'practice',
    timeLimitMinutes: null,
    smartMix: true,
    questionTypes: [...ALL_QUESTION_TYPES],
    focusTopics: [],
    customFocus: '',
    customQuizLanguage: null,
  };
}

export function hasActiveSessionDraft(draft: NewSessionDraft): boolean {
  return (
    draft.documents.length > 0 ||
    draft.studyPrompt.trim().length > 0 ||
    draft.teacherNotes.trim().length > 0 ||
    draft.collectionTitle.trim().length > 0 ||
    draft.customFocus.trim().length > 0 ||
    draft.focusTopics.length > 0 ||
    draft.sourceMode !== 'documents' ||
    draft.questionCount !== 8 ||
    draft.difficulty !== 'mixed' ||
    draft.mode !== 'practice' ||
    draft.timeLimitMinutes !== null ||
    !draft.smartMix ||
    draft.customQuizLanguage !== null
  );
}

export function loadDraftFromSessionStorage(): NewSessionDraft | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NewSessionDraft>;
    if (!parsed || typeof parsed !== 'object') return null;

    const base = createDefaultSessionDraft();
    return {
      ...base,
      ...parsed,
      sourceMode: parsed.sourceMode === 'topic' ? 'topic' : 'documents',
      collectionId:
        typeof parsed.collectionId === 'string' ? parsed.collectionId : null,
      loadedFromCollectionId:
        typeof parsed.loadedFromCollectionId === 'string'
          ? parsed.loadedFromCollectionId
          : null,
      collectionTitle:
        typeof parsed.collectionTitle === 'string' ? parsed.collectionTitle : '',
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      selectedDocIds: Array.isArray(parsed.selectedDocIds)
        ? parsed.selectedDocIds
        : [],
      studyPrompt:
        typeof parsed.studyPrompt === 'string' ? parsed.studyPrompt : '',
      teacherNotes:
        typeof parsed.teacherNotes === 'string' ? parsed.teacherNotes : '',
      questionCount:
        typeof parsed.questionCount === 'number' &&
        Number.isFinite(parsed.questionCount)
          ? Math.max(1, Math.min(25, Math.round(parsed.questionCount)))
          : base.questionCount,
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'medium' ||
        parsed.difficulty === 'hard' ||
        parsed.difficulty === 'mixed'
          ? parsed.difficulty
          : base.difficulty,
      mode: parsed.mode === 'exam' ? 'exam' : 'practice',
      timeLimitMinutes:
        typeof parsed.timeLimitMinutes === 'number' &&
        Number.isFinite(parsed.timeLimitMinutes) &&
        parsed.timeLimitMinutes > 0
          ? Math.round(parsed.timeLimitMinutes)
          : null,
      smartMix: typeof parsed.smartMix === 'boolean' ? parsed.smartMix : true,
      questionTypes:
        Array.isArray(parsed.questionTypes) && parsed.questionTypes.length > 0
          ? parsed.questionTypes
          : [...ALL_QUESTION_TYPES],
      focusTopics: Array.isArray(parsed.focusTopics) ? parsed.focusTopics : [],
      customFocus:
        typeof parsed.customFocus === 'string' ? parsed.customFocus : '',
      customQuizLanguage:
        parsed.customQuizLanguage === 'auto' ||
        parsed.customQuizLanguage === 'en' ||
        parsed.customQuizLanguage === 'de'
          ? parsed.customQuizLanguage
          : null,
    };
  } catch {
    return null;
  }
}

export function saveDraftToSessionStorage(draft: NewSessionDraft): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (!hasActiveSessionDraft(draft) && !draft.collectionId) {
      window.sessionStorage.removeItem(SESSION_DRAFT_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      SESSION_DRAFT_STORAGE_KEY,
      JSON.stringify(draft)
    );
  } catch {
    // Ignore storage quota or private-mode errors; in-memory draft still persists.
  }
}

export function clearDraftFromSessionStorage(): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(SESSION_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
