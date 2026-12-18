import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { open as openFileDialog } from '@tauri-apps/plugin-dialog';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileText,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  PenLine,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { useI18n } from '@/components/AppProviders';
import { SiteFooter } from '@/components/SiteFooter';
import { createDemoQuizSession } from '@/lib/demo/sample-data';
import { interpolate } from '@/lib/i18n';
import type { QuizLanguagePreference } from '@/lib/i18n/types';
import type { LearningCollection, ProcessedDocument } from '@/lib/schemas/document';
import type {
  QuestionType,
  QuizDifficultyConfig,
  QuizMode,
  QuizSession,
} from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import {
  generateQuiz,
  getAiAccountStatus,
  isTauriRuntime,
  parseDocumentFiles,
  parseDocumentPaths,
  type DesktopAiAccountStatus,
  type IncomingDocumentFile,
} from '@/lib/tauri/commands';
import { cn, formatBytes } from '@/lib/utils';

const ALL_TYPES: QuestionType[] = [
  'single_choice',
  'multiple_select',
  'true_false',
  'short_answer',
  'fill_in_blank',
  'matching',
  'ordering',
];

const DIALOG_EXTENSIONS = [
  'pdf',
  'docx',
  'pptx',
  'txt',
  'md',
  'markdown',
  'jpg',
  'jpeg',
  'png',
  'webp',
];

export default function NewSessionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const existingCollectionId = searchParams.get('collectionId');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { preferredQuizLanguage, t } = useI18n();

  const [aiConfig, setAiConfig] = useState<DesktopAiAccountStatus | null>(null);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);

  const [sourceMode, setSourceMode] = useState<'documents' | 'topic'>(
    'documents'
  );
  const [collectionId, setCollectionId] = useState<string | null>(
    existingCollectionId
  );
  const [collectionTitle, setCollectionTitle] = useState('');
  const [documents, setDocuments] = useState<ProcessedDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [studyPrompt, setStudyPrompt] = useState('');
  const [teacherNotes, setTeacherNotes] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadErrors, setUploadErrors] = useState<
    Array<{ filename: string; error: string }>
  >([]);

  const [questionCount, setQuestionCount] = useState(8);
  const [difficulty, setDifficulty] = useState<QuizDifficultyConfig>('mixed');
  const [mode, setMode] = useState<QuizMode>('practice');
  const [smartMix, setSmartMix] = useState(true);
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>(ALL_TYPES);
  const [focusTopics, setFocusTopics] = useState<string[]>([]);
  const [customFocus, setCustomFocus] = useState('');
  const [customQuizLanguage, setCustomQuizLanguage] =
    useState<QuizLanguagePreference | null>(null);
  const language = customQuizLanguage ?? preferredQuizLanguage;

  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  useEffect(() => {
    document.title = t.newSession.pageTitle;
  }, [t.newSession.pageTitle]);

  useEffect(() => {
    getAiAccountStatus()
      .then((d) => setAiConfig(d))
      .catch(() => setAiConfig(null));
  }, []);

  useEffect(() => {
    if (!existingCollectionId) return;
    storageRepo.getCollection(existingCollectionId).then((col) => {
      if (!col) return;
      setCollectionId(col.id);
      setCollectionTitle(col.title);
      setDocuments(col.documents);
      setSelectedDocIds(col.documents.map((d) => d.id));
      setStudyPrompt(col.studyPrompt ?? '');
      setTeacherNotes(col.teacherNotes ?? '');
      if (col.documents.length === 0 && col.studyPrompt) {
        setSourceMode('topic');
      }
    });
  }, [existingCollectionId]);

  const applyParsedDocuments = useCallback(
    (
      parsedDocs: ProcessedDocument[],
      errors: Array<{ filename: string; error: string }>
    ) => {
      if (errors.length > 0) {
        setUploadErrors(errors);
      }
      if (parsedDocs.length > 0) {
        setDocuments((prev) => [...prev, ...parsedDocs]);
        setSelectedDocIds((prev) => [
          ...prev,
          ...parsedDocs.map((d) => d.id),
        ]);
        setCollectionTitle((prevTitle) => {
          if (prevTitle.trim()) return prevTitle;
          return parsedDocs[0].filename
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ');
        });
      }
    },
    []
  );

  const handleFilePaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      setUploadErrors([]);
      setUploadingCount(paths.length);
      try {
        const res = await parseDocumentPaths(paths);
        applyParsedDocuments(res.documents, res.errors);
      } catch (err) {
        setUploadErrors([
          {
            filename: 'Files',
            error:
              err instanceof Error ? err.message : t.newSession.networkUploadError,
          },
        ]);
      } finally {
        setUploadingCount(0);
      }
    },
    [applyParsedDocuments, t.newSession.networkUploadError]
  );

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploadErrors([]);
    setUploadingCount(files.length);

    try {
      const payload: IncomingDocumentFile[] = await Promise.all(
        files.map(async (f) => ({
          filename: f.name,
          mimeType: f.type,
          bytes: Array.from(new Uint8Array(await f.arrayBuffer())),
        }))
      );
      const res = await parseDocumentFiles(payload);
      applyParsedDocuments(res.documents, res.errors);
    } catch (err) {
      setUploadErrors([
        {
          filename: 'Files',
          error:
            err instanceof Error ? err.message : t.newSession.networkUploadError,
        },
      ]);
    } finally {
      setUploadingCount(0);
    }
  };

  useEffect(() => {
    if (!isTauriRuntime() || sourceMode !== 'documents') return;
    let unlisten: (() => void) | undefined;

    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === 'enter' || event.payload.type === 'over') {
          setIsDragging(true);
        } else if (event.payload.type === 'leave') {
          setIsDragging(false);
        } else if (event.payload.type === 'drop') {
          setIsDragging(false);
          void handleFilePaths(event.payload.paths);
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => undefined);

    return () => {
      unlisten?.();
    };
  }, [sourceMode, handleFilePaths]);

  const handleSelectFilesClick = async () => {
    if (isTauriRuntime()) {
      const selected = await openFileDialog({
        multiple: true,
        filters: [{ name: 'Study Materials', extensions: DIALOG_EXTENSIONS }],
      });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      await handleFilePaths(paths);
      return;
    }
    fileInputRef.current?.click();
  };

  const availableTopics = Array.from(
    new Set(
      documents
        .filter((d) => selectedDocIds.includes(d.id))
        .flatMap((d) => d.detectedTopics)
    )
  ).slice(0, 18);

  const removeDocument = (docId: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
  };

  const toggleDocSelection = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId]
    );
  };

  const toggleTopic = (topic: string) => {
    setFocusTopics((prev) =>
      prev.includes(topic)
        ? prev.filter((tItem) => tItem !== topic)
        : [...prev, topic]
    );
  };

  const toggleQuestionType = (qt: QuestionType) => {
    setQuestionTypes((prev) => {
      if (prev.includes(qt)) {
        return prev.length > 1 ? prev.filter((item) => item !== qt) : prev;
      }
      return [...prev, qt];
    });
  };

  const isTopicMode = sourceMode === 'topic';
  const canGenerate = isTopicMode
    ? studyPrompt.trim().length >= 3
    : documents.length > 0 && selectedDocIds.length > 0;

  const topicExamples = [
    {
      label: t.newSession.topicExampleMathLabel,
      prompt: t.newSession.topicExampleMathPrompt,
    },
    {
      label: t.newSession.topicExampleCalcLabel,
      prompt: t.newSession.topicExampleCalcPrompt,
    },
    {
      label: t.newSession.topicExamplePhysLabel,
      prompt: t.newSession.topicExamplePhysPrompt,
    },
  ];

  const handleGenerate = async (forceDemo = false) => {
    if (!canGenerate) return;

    setGenerateError(null);
    setIsGenerating(true);

    const trimmedStudyPrompt = studyPrompt.trim();
    const trimmedTeacherNotes = teacherNotes.trim();
    const derivedTopicTitle =
      trimmedStudyPrompt.split(/[\n.!?]/)[0]?.slice(0, 56).trim() ||
      t.dashboard.topicPracticeBadge;
    const effectiveTitle =
      collectionTitle.trim() ||
      (!isTopicMode && documents[0]
        ? documents[0].filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
        : derivedTopicTitle);

    try {
      const now = new Date().toISOString();
      const savedColId = collectionId || crypto.randomUUID();
      const selectedTypes = smartMix ? ALL_TYPES : questionTypes;

      if (forceDemo) {
        const tempCol: LearningCollection = {
          id: savedColId,
          title: effectiveTitle,
          studyPrompt: isTopicMode ? trimmedStudyPrompt : undefined,
          teacherNotes: trimmedTeacherNotes || undefined,
          createdAt: now,
          updatedAt: now,
          documents: isTopicMode ? [] : documents,
          topics: focusTopics,
          isDemo: true,
        };
        const demoQuiz = createDemoQuizSession({
          collection: tempCol,
          mode,
          difficulty,
          questionCount,
          questionTypes: selectedTypes,
          focusTopics,
          language: language === 'auto' ? 'en' : language,
        });
        await storageRepo.saveCollection(tempCol);
        await storageRepo.saveQuiz(demoQuiz);
        navigate(`/quiz/${demoQuiz.id}`);
        return;
      }

      const data = await generateQuiz({
        collectionTitle: effectiveTitle,
        documents: isTopicMode ? [] : documents,
        selectedDocumentIds: isTopicMode ? [] : selectedDocIds,
        studyPrompt: isTopicMode ? trimmedStudyPrompt : undefined,
        teacherNotes: trimmedTeacherNotes || undefined,
        questionCount,
        difficulty,
        questionTypes: selectedTypes,
        smartMix,
        focusTopics,
        customFocus: customFocus.trim() || undefined,
        mode,
        language,
        useDemoMode: false,
      });

      const derivedTopics: string[] = isTopicMode
        ? Array.from(
            new Set(
              data.questions
                .map((q) => q.topic)
                .filter((topic): topic is string => Boolean(topic))
            )
          )
        : Array.from(new Set(documents.flatMap((d) => d.detectedTopics)));

      const collection: LearningCollection = {
        id: savedColId,
        title: effectiveTitle,
        studyPrompt: isTopicMode ? trimmedStudyPrompt : undefined,
        teacherNotes: trimmedTeacherNotes || undefined,
        createdAt: now,
        updatedAt: now,
        documents: isTopicMode ? [] : documents,
        topics: derivedTopics,
        isDemo: data.generatedBy === 'demo',
      };
      await storageRepo.saveCollection(collection);

      const quiz: QuizSession = {
        id: crypto.randomUUID(),
        collectionId: savedColId,
        collectionTitle: effectiveTitle,
        title: `${effectiveTitle} — ${
          mode === 'exam' ? t.dashboard.examMode : t.dashboard.practiceMode
        }`,
        createdAt: now,
        updatedAt: now,
        status: 'in_progress',
        mode,
        language: data.language || 'en',
        difficulty,
        generatedBy: data.generatedBy,
        model: data.model,
        insufficientMaterialNote: data.insufficientMaterialNote ?? null,
        sourceDocumentIds: isTopicMode ? [] : selectedDocIds,
        studyPrompt: isTopicMode ? trimmedStudyPrompt : undefined,
        teacherNotes: trimmedTeacherNotes || undefined,
        focusTopics,
        questions: data.questions,
        currentIndex: 0,
        answers: {},
        results: {},
        elapsedSeconds: 0,
      };
      await storageRepo.saveQuiz(quiz);
      navigate(`/quiz/${quiz.id}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : t.newSession.failedGenError;
      setGenerateError(msg);
      if (!aiConfig?.aiConfigured) {
        setAccountDialogOpen(true);
      }
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <AppHeader
        aiConfig={aiConfig}
        onAccountChange={(next) => {
          setAiConfig(next);
          if (next.aiConfigured) setGenerateError(null);
        }}
        externalDialogOpen={accountDialogOpen}
        onExternalDialogClose={() => setAccountDialogOpen(false)}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="border-b border-border-subtle pb-5">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            {t.newSession.eyebrow}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t.newSession.heading}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {t.newSession.subtitle}
          </p>
        </div>

        <div className="mt-8 space-y-8">
          <section
            aria-labelledby="upload-heading"
            className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <h2
              id="upload-heading"
              className="text-base font-semibold text-ink"
            >
              {t.newSession.sectionDocuments}
            </h2>

            <div
              role="group"
              aria-label={t.newSession.sourceModeLabel}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <button
                type="button"
                aria-pressed={!isTopicMode}
                onClick={() => {
                  setSourceMode('documents');
                  setGenerateError(null);
                }}
                className={cn(
                  'flex items-start gap-3 rounded-[7px] border p-3.5 text-left transition-colors',
                  !isTopicMode
                    ? 'border-accent-border bg-accent-soft'
                    : 'border-border-subtle bg-canvas hover:border-border-strong'
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px]',
                    !isTopicMode
                      ? 'bg-accent-solid text-white'
                      : 'bg-subtle text-ink-secondary'
                  )}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {t.newSession.modeDocumentsTitle}
                    </span>
                    <span className="rounded-[4px] border border-accent-border/60 bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-accent-text">
                      {t.newSession.modeDocumentsBadge}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-secondary">
                    {t.newSession.modeDocumentsDesc}
                  </span>
                </span>
                {!isTopicMode && (
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                aria-pressed={isTopicMode}
                onClick={() => {
                  setSourceMode('topic');
                  setGenerateError(null);
                }}
                className={cn(
                  'flex items-start gap-3 rounded-[7px] border p-3.5 text-left transition-colors',
                  isTopicMode
                    ? 'border-accent-border bg-accent-soft'
                    : 'border-border-subtle bg-canvas hover:border-border-strong'
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px]',
                    isTopicMode
                      ? 'bg-accent-solid text-white'
                      : 'bg-subtle text-ink-secondary'
                  )}
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">
                    {t.newSession.modeTopicTitle}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-secondary">
                    {t.newSession.modeTopicDesc}
                  </span>
                </span>
                {isTopicMode && (
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>

            {!isTopicMode ? (
              <>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files?.length) {
                      void handleFiles(e.dataTransfer.files);
                    }
                  }}
                  className={cn(
                    'mt-4 rounded-[8px] border border-dashed p-6 text-center transition-colors sm:p-8',
                    isDragging
                      ? 'border-accent-border bg-accent-soft'
                      : 'border-border-strong bg-canvas'
                  )}
                >
                  <Upload
                    className="mx-auto h-6 w-6 text-accent-text"
                    aria-hidden="true"
                  />
                  <p className="mt-2.5 text-sm font-medium text-ink">
                    {t.newSession.dropzoneTitle}
                  </p>
                  <p className="mt-1 font-mono text-xs text-ink-muted">
                    {t.newSession.dropzoneFormats}
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.pptx,.txt,.md,.markdown,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => {
                      if (e.target.files) {
                        void handleFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                    className="visually-hidden"
                    aria-label={t.newSession.selectFilesAria}
                  />

                  <button
                    type="button"
                    onClick={() => void handleSelectFilesClick()}
                    disabled={uploadingCount > 0}
                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50"
                  >
                    {uploadingCount > 0 ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>
                          {interpolate(t.newSession.processingFiles, {
                            count: uploadingCount,
                          })}
                        </span>
                      </>
                    ) : (
                      <span>{t.newSession.selectFiles}</span>
                    )}
                  </button>

                  {uploadingCount > 0 && (
                    <div className="mx-auto mt-4 max-w-xs">
                      <progress
                        className="lektio-progress"
                        aria-label={t.newSession.processingProgressAria}
                      />
                    </div>
                  )}

                  <div className="mx-auto mt-4 flex max-w-xl items-start gap-2 rounded-[6px] border border-border-subtle bg-surface px-3 py-2.5 text-left text-[11px] leading-relaxed text-ink-secondary">
                    <Lock
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>
                      {t.newSession.uploadDataNote}{' '}
                      <Link
                        to="/privacy"
                        className="font-medium text-accent-text underline"
                      >
                        {t.newSession.privacyLink}
                      </Link>
                    </span>
                  </div>
                </div>

                {uploadErrors.length > 0 && (
                  <div
                    role="alert"
                    className="mt-4 space-y-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3.5 text-sm text-incorrect"
                  >
                    {uploadErrors.map((err, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <div>
                          <span className="font-semibold">{err.filename}: </span>
                          <span className="text-ink">{err.error}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {documents.length > 0 && (
                  <div className="mt-5 space-y-4">
                    <div>
                      <label
                        htmlFor="collection-title"
                        className="block text-sm font-medium text-ink"
                      >
                        {t.newSession.collectionTitleLabel}
                      </label>
                      <input
                        id="collection-title"
                        type="text"
                        value={collectionTitle}
                        onChange={(e) => setCollectionTitle(e.target.value)}
                        placeholder={t.newSession.collectionTitlePlaceholder}
                        className="mt-1.5 min-h-11 w-full rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                        {interpolate(t.newSession.includedDocuments, {
                          selected: selectedDocIds.length,
                          total: documents.length,
                        })}
                      </p>
                      <div className="mt-2 divide-y divide-border-subtle rounded-[6px] border border-border-subtle">
                        {documents.map((doc) => {
                          const included = selectedDocIds.includes(doc.id);
                          return (
                            <div
                              key={doc.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={included}
                                  onChange={() => toggleDocSelection(doc.id)}
                                  className="h-4 w-4 shrink-0 accent-accent-solid"
                                />
                                <FileText
                                  className="h-4 w-4 shrink-0 text-accent-text"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-ink">
                                    {doc.filename}
                                  </p>
                                  <p className="font-mono text-xs text-ink-muted">
                                    {formatBytes(doc.sizeBytes)},{' '}
                                    {doc.wordCount.toLocaleString()} {t.common.words}
                                    {doc.pageCount
                                      ? `, ${doc.pageCount} ${t.common.pages}`
                                      : ''}
                                  </p>
                                </div>
                              </label>
                              <button
                                type="button"
                                onClick={() => removeDocument(doc.id)}
                                title={interpolate(t.newSession.removeFileAria, {
                                  filename: doc.filename,
                                })}
                                aria-label={interpolate(
                                  t.newSession.removeFileAria,
                                  { filename: doc.filename }
                                )}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] text-ink-muted hover:bg-incorrect-bg hover:text-incorrect"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-4 space-y-4 rounded-[8px] border border-border-subtle bg-canvas p-4 sm:p-5">
                <div>
                  <label
                    htmlFor="topic-collection-title"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.newSession.topicTitleLabel}
                  </label>
                  <input
                    id="topic-collection-title"
                    name="collectionTitle"
                    type="text"
                    value={collectionTitle}
                    onChange={(e) => setCollectionTitle(e.target.value)}
                    placeholder={t.newSession.topicTitlePlaceholder}
                    className="mt-1.5 min-h-11 w-full rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
                  />
                </div>

                <div>
                  <label
                    htmlFor="study-topic-prompt"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.newSession.studyPromptLabel}
                  </label>
                  <p
                    id="study-topic-hint"
                    className="mt-1 text-xs leading-relaxed text-ink-secondary"
                  >
                    {t.newSession.studyPromptHint}
                  </p>
                  <textarea
                    id="study-topic-prompt"
                    name="studyPrompt"
                    rows={4}
                    maxLength={4000}
                    aria-describedby="study-topic-hint"
                    value={studyPrompt}
                    onChange={(e) => setStudyPrompt(e.target.value)}
                    placeholder={t.newSession.studyPromptPlaceholder}
                    className="mt-2 min-h-[7rem] w-full resize-y rounded-[6px] border border-border-strong bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink"
                  />
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-ink-muted">
                      {t.newSession.topicExamplesLabel}
                    </span>
                    {topicExamples.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        onClick={() => {
                          setStudyPrompt(ex.prompt);
                          if (!collectionTitle.trim()) {
                            setCollectionTitle(ex.label);
                          }
                        }}
                        className="rounded-[5px] border border-border-subtle bg-surface px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-border-subtle pt-5">
              <label
                htmlFor="teacher-notes"
                className="flex items-center gap-2 text-sm font-medium text-ink"
              >
                <GraduationCap
                  className="h-4 w-4 shrink-0 text-accent-text"
                  aria-hidden="true"
                />
                <span>{t.newSession.teacherNotesLabel}</span>
              </label>
              <p
                id="teacher-notes-hint"
                className="mt-1 text-xs leading-relaxed text-ink-secondary"
              >
                {t.newSession.teacherNotesHint}
              </p>
              <textarea
                id="teacher-notes"
                name="teacherNotes"
                rows={2}
                maxLength={3000}
                aria-describedby="teacher-notes-hint"
                value={teacherNotes}
                onChange={(e) => setTeacherNotes(e.target.value)}
                placeholder={t.newSession.teacherNotesPlaceholder}
                className="mt-2 min-h-[4.75rem] w-full resize-y rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm leading-relaxed text-ink"
              />
            </div>

            <div className="mt-4 space-y-3 rounded-[6px] border border-border-subtle bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  <KeyRound
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      aiConfig?.aiConfigured ? 'text-accent-text' : 'text-partial'
                    )}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-ink">
                      {t.newSession.aiRequirementsPrefix}
                    </strong>{' '}
                    {aiConfig?.aiConfigured
                      ? interpolate(
                          isTopicMode
                            ? t.newSession.aiRequirementsReadyTopic
                            : t.newSession.aiRequirementsReady,
                          {
                            model: aiConfig.model,
                          }
                        )
                      : t.newSession.aiRequirementsMissing}
                  </span>
                </div>

                {aiConfig && !aiConfig.aiConfigured && (
                  <button
                    type="button"
                    onClick={() => setAccountDialogOpen(true)}
                    className="min-h-9 shrink-0 self-start rounded-[6px] border border-accent-border bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft-hover sm:self-auto"
                  >
                    {t.dashboard.connectAiButton}
                  </button>
                )}
              </div>

              <div className="flex items-start gap-2.5 border-t border-border-subtle pt-3">
                <Lock
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-ink">
                    {t.newSession.aiNoticePrefix}
                  </strong>{' '}
                  {isTopicMode
                    ? t.newSession.aiNoticeTopicBody
                    : t.newSession.aiNoticeBody}{' '}
                  <Link
                    to="/privacy"
                    className="font-medium text-accent-text underline"
                  >
                    {t.newSession.privacyLink}
                  </Link>
                  .
                </span>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="config-heading"
            className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
          >
            <h2
              id="config-heading"
              className="text-base font-semibold text-ink"
            >
              {t.newSession.sectionConfig}
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="question-count"
                  className="block text-sm font-medium text-ink"
                >
                  {t.newSession.questionCountLabel}
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {[5, 8, 10, 15, 20].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setQuestionCount(n)}
                      className={cn(
                        'min-h-10 rounded-[6px] border px-3 py-1.5 font-mono text-sm transition-colors',
                        questionCount === n
                          ? 'border-accent-solid bg-accent-solid text-white'
                          : 'border-border-subtle bg-canvas text-ink hover:border-border-strong'
                      )}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    id="question-count"
                    type="number"
                    min={1}
                    max={25}
                    value={questionCount}
                    onChange={(e) =>
                      setQuestionCount(
                        Math.max(1, Math.min(25, Number(e.target.value) || 5))
                      )
                    }
                    aria-label={t.newSession.customCountAria}
                    className="min-h-10 w-18 rounded-[6px] border border-border-strong bg-surface px-2.5 py-1.5 font-mono text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-ink">
                  {t.newSession.difficultyLabel}
                </span>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(
                    [
                      ['easy', t.newSession.diffEasy],
                      ['medium', t.newSession.diffMedium],
                      ['hard', t.newSession.diffHard],
                      ['mixed', t.newSession.diffMixed],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDifficulty(val)}
                      className={cn(
                        'min-h-10 rounded-[6px] border px-2 py-1.5 text-sm font-medium transition-colors',
                        difficulty === val
                          ? 'border-accent-solid bg-accent-solid text-white'
                          : 'border-border-subtle bg-canvas text-ink hover:border-border-strong'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-ink">
                  {t.newSession.learningModeLabel}
                </span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setMode('practice')}
                    className={cn(
                      'rounded-[6px] border p-3 text-left transition-colors',
                      mode === 'practice'
                        ? 'border-accent-border bg-accent-soft'
                        : 'border-border-subtle bg-canvas hover:border-border-strong'
                    )}
                  >
                    <span className="block text-sm font-semibold text-ink">
                      {t.newSession.modePracticeTitle}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-secondary">
                      {t.newSession.modePracticeDesc}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('exam')}
                    className={cn(
                      'rounded-[6px] border p-3 text-left transition-colors',
                      mode === 'exam'
                        ? 'border-accent-border bg-accent-soft'
                        : 'border-border-subtle bg-canvas hover:border-border-strong'
                    )}
                  >
                    <span className="block text-sm font-semibold text-ink">
                      {t.newSession.modeExamTitle}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-secondary">
                      {t.newSession.modeExamDesc}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="quiz-language"
                  className="block text-sm font-medium text-ink"
                >
                  {t.newSession.quizLanguageLabel}
                </label>
                <select
                  id="quiz-language"
                  value={language}
                  onChange={(e) =>
                    setCustomQuizLanguage(
                      e.target.value as QuizLanguagePreference
                    )
                  }
                  className="mt-2 min-h-11 w-full rounded-[6px] border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                >
                  <option value="auto">{t.newSession.quizLangAuto}</option>
                  <option value="de">{t.newSession.quizLangDe}</option>
                  <option value="en">{t.newSession.quizLangEn}</option>
                </select>
                <p className="mt-1 text-xs text-ink-muted">
                  {t.newSession.quizLanguageHint}
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-border-subtle pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">
                  {t.newSession.questionTypesLabel}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-accent-text">
                  <input
                    type="checkbox"
                    checked={smartMix}
                    onChange={(e) => setSmartMix(e.target.checked)}
                    className="h-4 w-4 accent-accent-solid"
                  />
                  <span>{t.newSession.smartMixLabel}</span>
                </label>
              </div>

              {!smartMix && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {ALL_TYPES.map((qt) => {
                    const active = questionTypes.includes(qt);
                    return (
                      <button
                        key={qt}
                        type="button"
                        onClick={() => toggleQuestionType(qt)}
                        className={cn(
                          'inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors',
                          active
                            ? 'border-accent-border bg-accent-soft text-accent-text'
                            : 'border-border-subtle bg-canvas text-ink-secondary'
                        )}
                      >
                        {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{t.quiz.types[qt]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-border-subtle pt-5">
              <label
                htmlFor="custom-focus"
                className="block text-sm font-medium text-ink"
              >
                {t.newSession.focusTopicsLabel}
              </label>
              {availableTopics.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {availableTopics.map((topic) => {
                    const active = focusTopics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleTopic(topic)}
                        className={cn(
                          'rounded-[5px] border px-2.5 py-1 text-xs transition-colors',
                          active
                            ? 'border-accent-solid bg-accent-solid text-white'
                            : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong'
                        )}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                id="custom-focus"
                type="text"
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder={t.newSession.focusTopicsPlaceholder}
                className="mt-2.5 min-h-11 w-full rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
              />
            </div>

            {generateError && (
              <div
                role="alert"
                className="mt-5 flex flex-col justify-between gap-3 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-4 text-sm text-incorrect sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-ink">{generateError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleGenerate(false)}
                  className="min-h-9 shrink-0 rounded-[5px] border border-incorrect bg-surface px-3 py-1.5 text-xs font-semibold text-incorrect hover:bg-incorrect-bg"
                >
                  {t.common.retry}
                </button>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5">
              <div className="text-xs text-ink-muted">
                <p>
                  {isTopicMode
                    ? !canGenerate
                      ? t.newSession.topicPromptMissingHint
                      : interpolate(t.newSession.readyTopicSummary, {
                          count: questionCount,
                        })
                    : selectedDocIds.length === 0
                      ? t.newSession.uploadPromptHint
                      : interpolate(t.newSession.readySummary, {
                          docs: selectedDocIds.length,
                          count: questionCount,
                        })}
                </p>
                {aiConfig && (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-secondary">
                    {aiConfig.aiConfigured && aiConfig.keyHint
                      ? interpolate(t.newSession.usingUserKey, {
                          hint: aiConfig.keyHint,
                          model: aiConfig.model,
                        })
                      : t.newSession.notConnectedHint}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {aiConfig && !aiConfig.aiConfigured && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAccountDialogOpen(true)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                    >
                      <span>{t.dashboard.connectAiButton}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isGenerating || !canGenerate}
                      onClick={() => handleGenerate(true)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-partial-border bg-partial-bg px-4 py-2 text-sm font-medium text-partial transition-colors hover:opacity-90 disabled:opacity-50"
                    >
                      <FlaskConical className="h-4 w-4" aria-hidden="true" />
                      <span>{t.newSession.generateDemo}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={isGenerating || !canGenerate}
                  onClick={() => handleGenerate(false)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{t.newSession.generatingWithGemini}</span>
                    </>
                  ) : (
                    <>
                      <span>{t.newSession.generateAndStart}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
