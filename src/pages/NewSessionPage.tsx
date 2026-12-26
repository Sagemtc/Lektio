import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  FileText,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  PenLine,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useAiAccount,
  useI18n,
  useSessionDraft,
} from '@/components/AppProviders';
import { SiteFooter } from '@/components/SiteFooter';
import { createDemoQuizSession } from '@/lib/demo/sample-data';
import { interpolate } from '@/lib/i18n';
import type { QuizLanguagePreference } from '@/lib/i18n/types';
import type { LearningCollection, ProcessedDocument } from '@/lib/schemas/document';
import type { QuestionType, QuizSession } from '@/lib/schemas/quiz';
import { ALL_QUESTION_TYPES } from '@/lib/session/draft';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import {
  generateQuiz,
  isTauriRuntime,
  parseDocumentFiles,
  parseDocumentPaths,
  pickAndParseDocuments,
  type IncomingDocumentFile,
} from '@/lib/tauri/commands';
import { cn, formatBytes } from '@/lib/utils';

const _DIALOG_EXTENSIONS = [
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
void _DIALOG_EXTENSIONS;

export default function NewSessionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const existingCollectionId = searchParams.get('collectionId');
  const queryFocus = searchParams.get('focus');
  const queryMode = searchParams.get('mode');
  const appliedQueryRef = useRef<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { preferredQuizLanguage, t } = useI18n();
  const { aiConfig, openAiDialog } = useAiAccount();
  const { draft, updateDraft, resetDraft, hasDraft } = useSessionDraft();

  const [isDragging, setIsDragging] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadErrors, setUploadErrors] = useState<
    Array<{ filename: string; error: string }>
  >([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const {
    sourceMode,
    collectionId,
    loadedFromCollectionId,
    collectionTitle,
    documents,
    selectedDocIds,
    studyPrompt,
    teacherNotes,
    questionCount,
    difficulty,
    mode,
    timeLimitMinutes,
    smartMix,
    questionTypes,
    focusTopics,
    customFocus,
    customQuizLanguage,
  } = draft;

  const language = customQuizLanguage ?? preferredQuizLanguage;

  useEffect(() => {
    document.title = t.newSession.pageTitle;
  }, [t.newSession.pageTitle]);

  useEffect(() => {
    const parsedFocus = queryFocus
      ? Array.from(
          new Set(
            queryFocus
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          )
        )
      : null;
    const parsedMode =
      queryMode === 'exam' || queryMode === 'practice' ? queryMode : null;
    const queryKey = `${existingCollectionId ?? ''}|${queryFocus ?? ''}|${queryMode ?? ''}`;

    if (existingCollectionId && loadedFromCollectionId !== existingCollectionId) {
      let cancelled = false;
      storageRepo.getCollection(existingCollectionId).then((col) => {
        if (cancelled || !col) return;
        appliedQueryRef.current = queryKey;
        updateDraft((prev) => ({
          ...prev,
          collectionId: col.id,
          loadedFromCollectionId: col.id,
          collectionTitle: col.title,
          documents: col.documents,
          selectedDocIds: col.documents.map((d) => d.id),
          studyPrompt: col.studyPrompt ?? '',
          teacherNotes: col.teacherNotes ?? '',
          sourceMode:
            col.documents.length === 0 && col.studyPrompt ? 'topic' : 'documents',
          ...(parsedFocus && parsedFocus.length > 0
            ? { focusTopics: parsedFocus }
            : {}),
          ...(parsedMode ? { mode: parsedMode } : {}),
        }));
      });

      return () => {
        cancelled = true;
      };
    }

    if ((parsedFocus || parsedMode) && appliedQueryRef.current !== queryKey) {
      appliedQueryRef.current = queryKey;
      updateDraft((prev) => ({
        ...prev,
        ...(parsedFocus && parsedFocus.length > 0
          ? { focusTopics: parsedFocus }
          : {}),
        ...(parsedMode ? { mode: parsedMode } : {}),
      }));
    }
  }, [
    existingCollectionId,
    loadedFromCollectionId,
    queryFocus,
    queryMode,
    updateDraft,
  ]);

  const applyParsedDocuments = useCallback(
    (
      parsedDocs: ProcessedDocument[],
      errors: Array<{ filename: string; error: string }>
    ) => {
      if (errors.length > 0) {
        setUploadErrors(errors);
      }
      if (parsedDocs.length > 0) {
        updateDraft((prev) => ({
          ...prev,
          documents: [...prev.documents, ...parsedDocs],
          selectedDocIds: [
            ...prev.selectedDocIds,
            ...parsedDocs.map((d) => d.id),
          ],
          collectionTitle: prev.collectionTitle.trim()
            ? prev.collectionTitle
            : parsedDocs[0].filename
                .replace(/\.[^.]+$/, '')
                .replace(/[_-]+/g, ' '),
        }));
      }
    },
    [updateDraft]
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
      setUploadErrors([]);
      try {
        const res = await pickAndParseDocuments();
        if (!res) return;
        applyParsedDocuments(res.documents, res.errors);
      } catch (err) {
        setUploadErrors([
          {
            filename: 'Files',
            error:
              err instanceof Error ? err.message : t.newSession.networkUploadError,
          },
        ]);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleStartOver = () => {
    resetDraft();
    setUploadErrors([]);
    setGenerateError(null);
    if (existingCollectionId) {
      navigate('/new', { replace: true });
    }
  };

  const availableTopics = Array.from(
    new Set([
      ...documents
        .filter((d) => selectedDocIds.includes(d.id))
        .flatMap((d) => d.detectedTopics),
      ...focusTopics,
    ])
  ).slice(0, 18);

  const selectedWordCount = documents
    .filter((d) => selectedDocIds.includes(d.id))
    .reduce((sum, d) => sum + d.wordCount, 0);
  const exceedsContextBudget = selectedWordCount > 36_000;

  const removeDocument = (docId: string) => {
    updateDraft((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== docId),
      selectedDocIds: prev.selectedDocIds.filter((id) => id !== docId),
    }));
  };

  const toggleDocSelection = (docId: string) => {
    updateDraft((prev) => ({
      ...prev,
      selectedDocIds: prev.selectedDocIds.includes(docId)
        ? prev.selectedDocIds.filter((id) => id !== docId)
        : [...prev.selectedDocIds, docId],
    }));
  };

  const toggleTopic = (topic: string) => {
    updateDraft((prev) => ({
      ...prev,
      focusTopics: prev.focusTopics.includes(topic)
        ? prev.focusTopics.filter((tItem) => tItem !== topic)
        : [...prev.focusTopics, topic],
    }));
  };

  const toggleQuestionType = (qt: QuestionType) => {
    updateDraft((prev) => {
      if (prev.questionTypes.includes(qt)) {
        return {
          ...prev,
          questionTypes:
            prev.questionTypes.length > 1
              ? prev.questionTypes.filter((item) => item !== qt)
              : prev.questionTypes,
        };
      }
      return {
        ...prev,
        questionTypes: [...prev.questionTypes, qt],
      };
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
      const selectedTypes = smartMix ? ALL_QUESTION_TYPES : questionTypes;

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
        if (mode === 'exam' && timeLimitMinutes) {
          demoQuiz.timeLimitSeconds = timeLimitMinutes * 60;
        }
        await storageRepo.saveCollection(tempCol);
        await storageRepo.saveQuiz(demoQuiz);
        resetDraft();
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
        contextTruncated: data.contextTruncated ? true : undefined,
        includedWords: data.contextTruncated ? data.includedWords : undefined,
        totalWords: data.contextTruncated ? data.totalWords : undefined,
        sourceDocumentIds: isTopicMode ? [] : selectedDocIds,
        studyPrompt: isTopicMode ? trimmedStudyPrompt : undefined,
        teacherNotes: trimmedTeacherNotes || undefined,
        focusTopics,
        questions: data.questions,
        currentIndex: 0,
        answers: {},
        results: {},
        elapsedSeconds: 0,
        timeLimitSeconds:
          mode === 'exam' && timeLimitMinutes
            ? timeLimitMinutes * 60
            : undefined,
      };
      await storageRepo.saveQuiz(quiz);
      resetDraft();
      navigate(`/quiz/${quiz.id}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : t.newSession.failedGenError;
      setGenerateError(msg);
      if (!aiConfig?.aiConfigured) {
        openAiDialog();
      }
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border-subtle pb-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              {t.newSession.eyebrow}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {t.newSession.heading}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              {t.newSession.subtitle}
            </p>
          </div>

          {hasDraft && (
            <button
              type="button"
              onClick={handleStartOver}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.newSession.startOver}</span>
            </button>
          )}
        </div>

        <div className="mt-7 space-y-6">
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
                  updateDraft({ sourceMode: 'documents' });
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
                  <span className="mt-0.5 block text-xs text-ink-secondary">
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
                  updateDraft({ sourceMode: 'topic' });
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
                  <span className="mt-0.5 block text-xs text-ink-secondary">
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
                    'mt-4 rounded-[8px] border border-dashed p-6 text-center transition-colors',
                    isDragging
                      ? 'border-accent-border bg-accent-soft'
                      : 'border-border-strong bg-canvas'
                  )}
                >
                  <Upload
                    className="mx-auto h-5 w-5 text-accent-text"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-medium text-ink">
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
                    className="mt-3.5 inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50"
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
                    <div className="mx-auto mt-3 max-w-xs">
                      <progress
                        className="lektio-progress"
                        aria-label={t.newSession.processingProgressAria}
                      />
                    </div>
                  )}
                </div>

                {uploadErrors.length > 0 && (
                  <div
                    role="alert"
                    className="mt-4 space-y-1.5 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3 text-sm text-incorrect"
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
                        onChange={(e) =>
                          updateDraft({ collectionTitle: e.target.value })
                        }
                        placeholder={t.newSession.collectionTitlePlaceholder}
                        className="mt-1.5 min-h-10 w-full rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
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
                                    {formatBytes(doc.sizeBytes)} ·{' '}
                                    {doc.wordCount.toLocaleString()} {t.common.words}
                                    {doc.pageCount
                                      ? ` · ${doc.pageCount} ${t.common.pages}`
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
                      {exceedsContextBudget && (
                        <div
                          role="status"
                          className="mt-3 flex items-start gap-2.5 rounded-[6px] border border-partial-border bg-partial-bg p-3 text-xs leading-relaxed text-ink-secondary"
                        >
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-partial"
                            aria-hidden="true"
                          />
                          <span>
                            {interpolate(t.v2Quiz.longMaterialWarning, {
                              total: selectedWordCount.toLocaleString(),
                              limit: (36_000).toLocaleString(),
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-4 space-y-4 rounded-[8px] border border-border-subtle bg-canvas p-4">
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
                    onChange={(e) =>
                      updateDraft({ collectionTitle: e.target.value })
                    }
                    placeholder={t.newSession.topicTitlePlaceholder}
                    className="mt-1.5 min-h-10 w-full rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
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
                    className="mt-0.5 text-xs text-ink-muted"
                  >
                    {t.newSession.studyPromptHint}
                  </p>
                  <textarea
                    id="study-topic-prompt"
                    name="studyPrompt"
                    rows={3}
                    maxLength={4000}
                    aria-describedby="study-topic-hint"
                    value={studyPrompt}
                    onChange={(e) =>
                      updateDraft({ studyPrompt: e.target.value })
                    }
                    placeholder={t.newSession.studyPromptPlaceholder}
                    className="mt-2 min-h-[5.5rem] w-full resize-y rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-ink-muted">
                      {t.newSession.topicExamplesLabel}
                    </span>
                    {topicExamples.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            studyPrompt: ex.prompt,
                            collectionTitle: prev.collectionTitle.trim()
                              ? prev.collectionTitle
                              : ex.label,
                          }))
                        }
                        className="rounded-[5px] border border-border-subtle bg-surface px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-border-subtle pt-4">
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
                className="mt-0.5 text-xs text-ink-muted"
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
                onChange={(e) => updateDraft({ teacherNotes: e.target.value })}
                placeholder={t.newSession.teacherNotesPlaceholder}
                className="mt-2 min-h-[4rem] w-full resize-y rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border-subtle bg-canvas px-3.5 py-2.5 text-xs text-ink-secondary">
              <div className="flex flex-wrap items-center gap-2">
                {aiConfig?.aiConfigured ? (
                  <KeyRound
                    className="h-3.5 w-3.5 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                ) : (
                  <Lock
                    className="h-3.5 w-3.5 shrink-0 text-partial"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {aiConfig?.aiConfigured
                    ? interpolate(
                        isTopicMode
                          ? t.newSession.aiRequirementsReadyTopic
                          : t.newSession.aiRequirementsReady,
                        { model: aiConfig.model }
                      )
                    : t.newSession.aiRequirementsMissing}{' '}
                  <Link
                    to="/privacy"
                    className="font-medium text-accent-text underline"
                  >
                    {t.newSession.privacyLink}
                  </Link>
                </span>
              </div>

              {aiConfig && !aiConfig.aiConfigured && (
                <button
                  type="button"
                  onClick={() => openAiDialog()}
                  className="min-h-8 shrink-0 rounded-[5px] border border-accent-border bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-text hover:bg-accent-soft-hover"
                >
                  {t.dashboard.connectAiButton}
                </button>
              )}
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

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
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
                      onClick={() => updateDraft({ questionCount: n })}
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
                      updateDraft({
                        questionCount: Math.max(
                          1,
                          Math.min(25, Number(e.target.value) || 5)
                        ),
                      })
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
                      onClick={() => updateDraft({ difficulty: val })}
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
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateDraft({ mode: 'practice' })}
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
                    onClick={() => updateDraft({ mode: 'exam' })}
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

                {mode === 'exam' && (
                  <div className="mt-3 rounded-[6px] border border-border-subtle bg-canvas p-3">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                      <Clock className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                      <span>{t.v2Quiz.timeLimitLabel}</span>
                    </span>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {([null, 10, 20, 30, 45, 60] as const).map((mins) => {
                        const active = timeLimitMinutes === mins;
                        return (
                          <button
                            key={mins === null ? 'none' : mins}
                            type="button"
                            onClick={() =>
                              updateDraft({ timeLimitMinutes: mins })
                            }
                            className={cn(
                              'min-h-8 rounded-[5px] border px-2.5 py-1 font-mono text-xs transition-colors',
                              active
                                ? 'border-accent-solid bg-accent-solid text-white'
                                : 'border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                            )}
                          >
                            {mins === null
                              ? t.v2Quiz.timeLimitNone
                              : interpolate(t.v2Quiz.timeLimitMinutes, {
                                  min: mins,
                                })}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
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
                    updateDraft({
                      customQuizLanguage: e.target
                        .value as QuizLanguagePreference,
                    })
                  }
                  className="mt-2 min-h-10 w-full rounded-[6px] border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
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

            <div className="mt-5 border-t border-border-subtle pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">
                  {t.newSession.questionTypesLabel}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-accent-text">
                  <input
                    type="checkbox"
                    checked={smartMix}
                    onChange={(e) =>
                      updateDraft({ smartMix: e.target.checked })
                    }
                    className="h-4 w-4 accent-accent-solid"
                  />
                  <span>{t.newSession.smartMixLabel}</span>
                </label>
              </div>

              {!smartMix && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {ALL_QUESTION_TYPES.map((qt) => {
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

            <div className="mt-5 border-t border-border-subtle pt-4">
              <label
                htmlFor="custom-focus"
                className="block text-sm font-medium text-ink"
              >
                {t.newSession.focusTopicsLabel}
              </label>
              {availableTopics.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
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
                onChange={(e) => updateDraft({ customFocus: e.target.value })}
                placeholder={t.newSession.focusTopicsPlaceholder}
                className="mt-2 min-h-10 w-full rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
              />
            </div>

            {generateError && (
              <div
                role="alert"
                className="mt-5 flex flex-col justify-between gap-3 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3.5 text-sm text-incorrect sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-ink">{generateError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerate(false)}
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

              <div className="flex flex-wrap items-center gap-2.5">
                {aiConfig && !aiConfig.aiConfigured && (
                  <>
                    <button
                      type="button"
                      onClick={() => openAiDialog()}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                    >
                      <span>{t.dashboard.connectAiButton}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isGenerating || !canGenerate}
                      onClick={() => void handleGenerate(true)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-partial-border bg-partial-bg px-4 py-2 text-sm font-medium text-partial transition-colors hover:opacity-90 disabled:opacity-50"
                    >
                      <FlaskConical className="h-4 w-4" aria-hidden="true" />
                      <span>{t.newSession.generateDemo}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={isGenerating || !canGenerate}
                  onClick={() => void handleGenerate(false)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-[6px] bg-accent-solid px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50"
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
