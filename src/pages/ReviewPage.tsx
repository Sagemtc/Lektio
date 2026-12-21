import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  CheckCircle2,
  Clock,
  Eye,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAiAccount, useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { SourceCitation } from '@/components/quiz/SourceCitation';
import { createDemoGeneratedFlashcards } from '@/lib/demo/mastery-demo';
import { interpolate } from '@/lib/i18n';
import type { LearningCollection } from '@/lib/schemas/document';
import type { CardState, ReviewCard } from '@/lib/schemas/mastery';
import {
  computeRetrievability,
  createNewReviewCard,
  formatIntervalLabel,
  previewIntervals,
  scheduleReviewCard,
  type FsrsRating,
} from '@/lib/study/fsrs';
import { DATA_CHANGE_EVENT, storageRepo } from '@/lib/storage/tauri-sqlite';
import { generateFlashcards } from '@/lib/tauri/commands';
import { cn } from '@/lib/utils';

type ReviewMode = 'due' | 'all';

const MS_PER_DAY = 86_400_000;

export default function ReviewPage() {
  const { locale, t } = useI18n();
  const { aiConfig } = useAiAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCollectionId = searchParams.get('collectionId') ?? '';
  const shouldAutoGenerate = searchParams.get('generate') === '1';

  const [collections, setCollections] = useState<LearningCollection[]>([]);
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [mode, setMode] = useState<ReviewMode>('due');
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [savingRating, setSavingRating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit card dialog state
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<ReviewCard | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [newCollectionId, setNewCollectionId] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [formError, setFormError] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  // Generate flashcards dialog state
  const genDialogRef = useRef<HTMLDialogElement>(null);
  const autoOpenedGenRef = useRef(false);
  const [genDialogOpen, setGenDialogOpen] = useState(false);
  const [genCollectionId, setGenCollectionId] = useState('');
  const [genCount, setGenCount] = useState(8);
  const [genFocus, setGenFocus] = useState('');
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState('');
  const [genDrafts, setGenDrafts] = useState<ReviewCard[]>([]);
  const [genSaving, setGenSaving] = useState(false);

  useEffect(() => {
    document.title = `${t.v2Review.title} — Lektio`;
  }, [t.v2Review.title]);

  useEffect(() => {
    let active = true;
    const fetchAll = () => {
      Promise.all([
        storageRepo.listCollections(),
        storageRepo.listReviewCards(),
      ])
        .then(([cols, allCards]) => {
          if (!active) return;
          setCollections(cols);
          setCards(allCards);
          setNowMs(Date.now());
        })
        .catch(() => {
          // Keep current state on transient failure.
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    fetchAll();
    const onDataChange = () => {
      fetchAll();
    };
    window.addEventListener(DATA_CHANGE_EVENT, onDataChange);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, onDataChange);
    };
  }, []);

  const handleCollectionFilterChange = (nextId: string) => {
    setRevealed(false);
    setPracticeAhead(false);
    const nextParams = new URLSearchParams(searchParams);
    if (nextId) {
      nextParams.set('collectionId', nextId);
    } else {
      nextParams.delete('collectionId');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const collectionMap = useMemo(() => {
    const map = new Map<string, LearningCollection>();
    for (const col of collections) {
      map.set(col.id, col);
    }
    return map;
  }, [collections]);

  const scopedCards = useMemo(() => {
    if (!selectedCollectionId) return cards;
    return cards.filter((c) => c.collectionId === selectedCollectionId);
  }, [cards, selectedCollectionId]);

  const nowIso = useMemo(() => new Date(nowMs).toISOString(), [nowMs]);

  const dueQueue = useMemo(() => {
    return [...scopedCards]
      .filter((c) => c.dueAt <= nowIso)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }, [scopedCards, nowIso]);

  const futureCards = useMemo(() => {
    return [...scopedCards]
      .filter((c) => c.dueAt > nowIso)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }, [scopedCards, nowIso]);

  const activeQueue = practiceAhead && dueQueue.length === 0 ? futureCards : dueQueue;
  const currentCard = activeQueue[0] ?? null;

  const nextDueCard = futureCards[0] ?? null;
  const nextDueDays = nextDueCard
    ? Math.max(0, (new Date(nextDueCard.dueAt).getTime() - nowMs) / MS_PER_DAY)
    : null;

  const filteredAllCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...scopedCards].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.topic.toLowerCase().includes(q) ||
        (collectionMap.get(c.collectionId)?.title.toLowerCase().includes(q) ?? false)
    );
  }, [scopedCards, searchQuery, collectionMap]);

  const intervalPreviews = useMemo(() => {
    if (!currentCard) return null;
    return previewIntervals(currentCard);
  }, [currentCard]);

  const handleRate = useCallback(
    async (rating: FsrsRating) => {
      if (!currentCard || savingRating) return;
      setSavingRating(true);
      try {
        const updated = scheduleReviewCard(currentCard, rating);
        await storageRepo.saveReviewCard(updated);
        setNowMs(Date.now());
        setCards((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
        setRevealed(false);
      } finally {
        setSavingRating(false);
      }
    },
    [currentCard, savingRating]
  );

  // Keyboard shortcuts for active recall queue
  useEffect(() => {
    if (mode !== 'due' || !currentCard || dialogOpen || genDialogOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' && !revealed) {
        e.preventDefault();
        setRevealed(true);
        return;
      }

      if (revealed) {
        if (e.key === '1') {
          e.preventDefault();
          void handleRate(1);
        } else if (e.key === '2') {
          e.preventDefault();
          void handleRate(2);
        } else if (e.key === '3') {
          e.preventDefault();
          void handleRate(3);
        } else if (e.key === '4') {
          e.preventDefault();
          void handleRate(4);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, currentCard, dialogOpen, genDialogOpen, revealed, handleRate]);

  const openAddDialog = () => {
    setEditingCard(null);
    setPreviewMode(false);
    setNewCollectionId(selectedCollectionId || collections[0]?.id || '');
    setNewTopic('');
    setNewFront('');
    setNewBack('');
    setFormError('');
    setDialogOpen(true);
    dialogRef.current?.showModal();
  };

  const openEditDialog = (card: ReviewCard) => {
    setEditingCard(card);
    setPreviewMode(false);
    setNewCollectionId(card.collectionId);
    setNewTopic(card.topic);
    setNewFront(card.front);
    setNewBack(card.back);
    setFormError('');
    setDialogOpen(true);
    dialogRef.current?.showModal();
  };

  const closeAddDialog = () => {
    dialogRef.current?.close();
    setDialogOpen(false);
    setEditingCard(null);
    setPreviewMode(false);
  };

  const openGenerateDialog = useCallback(
    (colIdOverride?: string) => {
      setGenCollectionId(
        colIdOverride || selectedCollectionId || collections[0]?.id || ''
      );
      setGenCount(8);
      setGenFocus('');
      setGenError('');
      setGenDrafts([]);
      setGenDialogOpen(true);
      genDialogRef.current?.showModal();
    },
    [selectedCollectionId, collections]
  );

  const closeGenerateDialog = () => {
    genDialogRef.current?.close();
    setGenDialogOpen(false);
    setGenError('');
    if (searchParams.get('generate')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('generate');
      setSearchParams(nextParams, { replace: true });
    }
  };

  useEffect(() => {
    if (
      !loading &&
      shouldAutoGenerate &&
      collections.length > 0 &&
      !autoOpenedGenRef.current
    ) {
      autoOpenedGenRef.current = true;
      const targetId = selectedCollectionId || collections[0]?.id || '';
      setGenCollectionId(targetId);
      setGenCount(8);
      setGenFocus('');
      setGenError('');
      setGenDrafts([]);
      setGenDialogOpen(true);
      genDialogRef.current?.showModal();
    }
  }, [loading, shouldAutoGenerate, collections, selectedCollectionId]);

  const handleGenerateDrafts = async () => {
    const targetCol = collections.find((c) => c.id === genCollectionId);
    if (!targetCol) return;
    setGenLoading(true);
    setGenError('');
    try {
      let generated: ReviewCard[];
      if (aiConfig?.aiConfigured && !targetCol.isDemo) {
        generated = await generateFlashcards({
          collectionId: targetCol.id,
          collectionTitle: targetCol.title,
          documents: targetCol.documents,
          studyPrompt: targetCol.studyPrompt,
          teacherNotes: targetCol.teacherNotes,
          focusTopics: genFocus.trim()
            ? [genFocus.trim()]
            : targetCol.topics.slice(0, 6),
          cardCount: genCount,
          language: locale,
        });
      } else {
        generated = createDemoGeneratedFlashcards(
          targetCol,
          genCount,
          locale,
          genFocus.trim() || undefined
        );
      }
      setGenDrafts(generated);
    } catch (err) {
      setGenError(
        `${t.v2Review.generateErrorPrefix} ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setGenLoading(false);
    }
  };

  const updateDraftField = (
    draftId: string,
    field: 'topic' | 'front' | 'back',
    value: string
  ) => {
    setGenDrafts((prev) =>
      prev.map((d) => (d.id === draftId ? { ...d, [field]: value } : d))
    );
  };

  const removeDraft = (draftId: string) => {
    setGenDrafts((prev) => prev.filter((d) => d.id !== draftId));
  };

  const handleSaveDrafts = async () => {
    const validDrafts = genDrafts
      .map((d) => ({
        ...d,
        topic: d.topic.trim() || 'General',
        front: d.front.trim(),
        back: d.back.trim(),
      }))
      .filter((d) => d.front.length > 0 && d.back.length > 0);
    if (validDrafts.length === 0) return;
    setGenSaving(true);
    try {
      await storageRepo.saveReviewCardsBatch(validDrafts);
      setCards((prev) => [...validDrafts, ...prev]);
      setNowMs(Date.now());
      setMode('due');
      setPracticeAhead(false);
      setRevealed(false);
      closeGenerateDialog();
    } finally {
      setGenSaving(false);
    }
  };

  const handleCreateOrUpdateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionId || !newFront.trim() || !newBack.trim()) {
      setFormError(t.v2Review.validationRequired);
      return;
    }

    setSavingCard(true);
    setFormError('');
    try {
      if (editingCard) {
        const updated: ReviewCard = {
          ...editingCard,
          collectionId: newCollectionId,
          topic: newTopic.trim() || 'General',
          front: newFront.trim(),
          back: newBack.trim(),
          updatedAt: new Date().toISOString(),
        };
        await storageRepo.saveReviewCard(updated);
        setCards((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
      } else {
        const card = createNewReviewCard({
          collectionId: newCollectionId,
          topic: newTopic.trim() || 'General',
          front: newFront.trim(),
          back: newBack.trim(),
        });
        await storageRepo.saveReviewCard(card);
        setCards((prev) => [card, ...prev]);
      }
      closeAddDialog();
    } finally {
      setSavingCard(false);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    await storageRepo.deleteReviewCard(cardId);
    setCards((prev) => prev.filter((c) => c.id !== cardId));
  };

  const stateLabel = (state: CardState): string => {
    switch (state) {
      case 'new':
        return t.v2Review.stateNew;
      case 'learning':
        return t.v2Review.stateLearning;
      case 'review':
        return t.v2Review.stateReview;
      case 'relearning':
        return t.v2Review.stateRelearning;
    }
  };

  const stateBadgeClass = (state: CardState): string => {
    switch (state) {
      case 'new':
        return 'border-accent-border bg-accent-soft text-accent-text';
      case 'learning':
        return 'border-partial-border bg-partial-bg text-partial';
      case 'review':
        return 'border-correct-border bg-correct-bg text-correct';
      case 'relearning':
        return 'border-incorrect-border bg-incorrect-bg text-incorrect';
    }
  };

  const ratingButtons: Array<{
    rating: FsrsRating;
    label: string;
    className: string;
  }> = [
    {
      rating: 1,
      label: t.v2Review.ratingAgain,
      className:
        'border-incorrect-border bg-incorrect-bg text-incorrect hover:opacity-90',
    },
    {
      rating: 2,
      label: t.v2Review.ratingHard,
      className:
        'border-partial-border bg-partial-bg text-partial hover:opacity-90',
    },
    {
      rating: 3,
      label: t.v2Review.ratingGood,
      className:
        'border-correct-border bg-correct-bg text-correct hover:opacity-90',
    },
    {
      rating: 4,
      label: t.v2Review.ratingEasy,
      className:
        'border-accent-border bg-accent-soft text-accent-text hover:bg-accent-soft-hover',
    },
  ];

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <header className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t.v2Review.title}
              </h1>
              <span className="rounded-[5px] border border-accent-border bg-accent-soft px-2 py-0.5 font-mono text-xs font-medium text-accent-text">
                {interpolate(t.v2Review.dueCount, { count: dueQueue.length })}
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-secondary">
              {t.v2Review.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => openGenerateDialog()}
              disabled={collections.length === 0}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-accent-solid px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{t.v2Review.generateCards}</span>
            </button>
            <button
              type="button"
              onClick={openAddDialog}
              disabled={collections.length === 0}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.v2Review.addCard}</span>
            </button>
          </div>
        </header>

        {/* Controls Bar */}
        <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <label
              htmlFor="review-collection-filter"
              className="text-xs font-medium text-ink-muted"
            >
              {t.v2Review.collectionFilter}
            </label>
            <select
              id="review-collection-filter"
              value={selectedCollectionId}
              onChange={(e) => handleCollectionFilterChange(e.target.value)}
              className="min-h-9 max-w-[260px] rounded-[6px] border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-ink focus:border-accent-solid focus:outline-none"
            >
              <option value="">{t.v2Review.allCollections}</option>
              {collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.title}
                </option>
              ))}
            </select>
          </div>

          <div
            role="tablist"
            aria-label={t.v2Review.title}
            className="inline-flex self-start rounded-[6px] border border-border-subtle bg-surface p-0.5 sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'due'}
              onClick={() => {
                setMode('due');
                setRevealed(false);
              }}
              className={cn(
                'min-h-8 rounded-[5px] px-3 py-1 text-xs font-medium transition-colors',
                mode === 'due'
                  ? 'bg-accent-solid text-white'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              {t.v2Review.modeDue} ({dueQueue.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'all'}
              onClick={() => setMode('all')}
              className={cn(
                'min-h-8 rounded-[5px] px-3 py-1 text-xs font-medium transition-colors',
                mode === 'all'
                  ? 'bg-accent-solid text-white'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              {t.v2Review.modeAll} ({scopedCards.length})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="mt-8 h-64 animate-pulse rounded-[10px] border border-border-subtle bg-surface" />
        ) : mode === 'due' ? (
          <section className="mt-6">
            {practiceAhead && dueQueue.length === 0 && activeQueue.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-partial-border bg-partial-bg px-4 py-2.5 text-xs text-partial">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.v2Review.practiceAheadBanner}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPracticeAhead(false);
                    setRevealed(false);
                  }}
                  className="font-semibold underline hover:opacity-80"
                >
                  {t.v2Review.backToDue}
                </button>
              </div>
            )}

            {currentCard ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between font-mono text-xs text-ink-muted">
                  <span>
                    {interpolate(t.v2Review.progressLabel, {
                      remaining: activeQueue.length,
                    })}
                  </span>
                  <span className="hidden sm:inline">
                    {t.v2Review.pressSpaceHint}
                  </span>
                </div>

                <article className="rounded-[10px] border border-border-subtle bg-surface p-5 shadow-sm sm:p-7">
                  {/* Card Meta */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-[4px] bg-subtle px-2 py-0.5 text-xs font-medium text-ink-secondary">
                        {collectionMap.get(currentCard.collectionId)?.title ??
                          'Collection'}
                      </span>
                      <span className="rounded-[4px] border border-border-subtle bg-canvas px-2 py-0.5 text-xs font-medium text-ink">
                        {currentCard.topic}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold',
                          stateBadgeClass(currentCard.state)
                        )}
                      >
                        {stateLabel(currentCard.state)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditDialog(currentCard)}
                        title={t.v2Review.editCardAria}
                        aria-label={t.v2Review.editCardAria}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Front */}
                  <div className="py-6">
                    <div className="text-base leading-relaxed text-ink sm:text-lg">
                      <RichText text={currentCard.front} />
                    </div>
                  </div>

                  {/* Answer Section */}
                  {revealed ? (
                    <div className="space-y-4 border-t border-border-subtle pt-5">
                      <div className="rounded-[8px] border border-accent-border/40 bg-canvas p-4 text-sm leading-relaxed text-ink sm:text-base">
                        <RichText text={currentCard.back} />
                      </div>

                      {currentCard.source && (
                        <SourceCitation source={currentCard.source} compact />
                      )}

                      <div className="pt-2">
                        <p className="mb-2.5 text-center text-xs font-medium text-ink-muted">
                          {t.v2Review.ratePrompt}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          {ratingButtons.map((btn) => {
                            const intervalDays =
                              intervalPreviews?.[btn.rating] ?? 0;
                            return (
                              <button
                                key={btn.rating}
                                type="button"
                                disabled={savingRating}
                                onClick={() => void handleRate(btn.rating)}
                                className={cn(
                                  'flex min-h-14 flex-col items-center justify-center rounded-[7px] border px-3 py-2 transition-colors disabled:opacity-50',
                                  btn.className
                                )}
                              >
                                <span className="flex items-center gap-1.5 text-sm font-semibold">
                                  <kbd className="rounded border border-current/30 px-1 py-0 font-mono text-[10px] opacity-80">
                                    {btn.rating}
                                  </kbd>
                                  <span>{btn.label}</span>
                                </span>
                                <span className="mt-0.5 font-mono text-[11px] opacity-80">
                                  {formatIntervalLabel(intervalDays, locale)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-border-subtle pt-5">
                      <button
                        type="button"
                        onClick={() => setRevealed(true)}
                        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[7px] bg-accent-solid px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>{t.v2Review.showAnswer}</span>
                      </button>
                    </div>
                  )}
                </article>

                <p className="text-center font-mono text-[11px] text-ink-muted sm:hidden">
                  {t.v2Review.shortcutHint}
                </p>
              </div>
            ) : scopedCards.length === 0 ? (
              <div className="rounded-[10px] border border-border-subtle bg-surface p-8 text-center sm:p-10">
                <Layers
                  className="mx-auto h-9 w-9 text-ink-muted"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-lg font-semibold text-ink">
                  {t.v2Review.noCardsTitle}
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-secondary">
                  {t.v2Review.noCardsDesc}
                </p>
                {collections.length > 0 && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openGenerateDialog()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>{t.v2Review.generateCards}</span>
                    </button>
                    <button
                      type="button"
                      onClick={openAddDialog}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{t.v2Review.addCard}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-[10px] border border-correct-border bg-surface p-8 text-center sm:p-10">
                <CheckCircle2
                  className="mx-auto h-10 w-10 text-correct"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-xl font-semibold text-ink">
                  {t.v2Review.allCaughtUp}
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  {t.v2Review.allCaughtUpDesc}
                </p>

                {nextDueCard && nextDueDays !== null && (
                  <div className="mt-4 inline-flex flex-col items-center gap-1 rounded-[7px] border border-border-subtle bg-canvas px-4 py-2.5 text-xs text-ink-secondary">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <Clock className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                      {interpolate(t.v2Review.nextDueIn, {
                        interval: formatIntervalLabel(nextDueDays, locale),
                      })}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {interpolate(t.v2Review.nextDueAt, {
                        date: new Date(nextDueCard.dueAt).toLocaleString(
                          locale === 'de' ? 'de-DE' : 'en-US',
                          {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          }
                        ),
                      })}
                    </span>
                  </div>
                )}

                {futureCards.length > 0 && (
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeAhead(true);
                        setRevealed(false);
                      }}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>{t.v2Review.practiceAhead}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        ) : (
          /* All Cards Mode */
          <section className="mt-6 space-y-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.v2Review.searchPlaceholder}
                className="min-h-10 w-full rounded-[7px] border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent-solid focus:outline-none"
              />
            </div>

            {filteredAllCards.length === 0 ? (
              <div className="rounded-[8px] border border-border-subtle bg-surface p-8 text-center text-sm text-ink-secondary">
                {scopedCards.length === 0
                  ? t.v2Review.noCardsDesc
                  : t.v2Review.noMatchingCards}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[8px] border border-border-subtle bg-surface">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-canvas text-xs font-medium uppercase tracking-wider text-ink-muted">
                      <th className="px-4 py-2.5">{t.v2Review.columnFront}</th>
                      <th className="px-3 py-2.5">{t.v2Review.columnTopic}</th>
                      <th className="px-3 py-2.5">{t.v2Review.columnState}</th>
                      <th className="px-3 py-2.5 text-right">
                        {t.v2Review.columnRetention}
                      </th>
                      <th className="px-3 py-2.5">{t.v2Review.columnDue}</th>
                      <th className="w-20 px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredAllCards.map((card) => {
                      const isDue = card.dueAt <= nowIso;
                      const retrievability = Math.round(
                        computeRetrievability(card) * 100
                      );
                      const daysUntilDue =
                        (new Date(card.dueAt).getTime() - nowMs) /
                        MS_PER_DAY;
                      return (
                        <tr
                          key={card.id}
                          className="transition-colors hover:bg-canvas/60"
                        >
                          <td className="max-w-[300px] px-4 py-3 text-ink">
                            <div className="line-clamp-2 text-sm">
                              <RichText text={card.front} inline />
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs text-ink-secondary">
                            <span className="rounded-[4px] bg-subtle px-2 py-0.5">
                              {card.topic}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={cn(
                                'rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-medium',
                                stateBadgeClass(card.state)
                              )}
                            >
                              {stateLabel(card.state)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs text-ink-secondary">
                            {card.reps > 0 || card.lastReviewedAt
                              ? `${retrievability}%`
                              : '—'}
                          </td>
                          <td className="px-3 py-3 font-mono text-xs">
                            {isDue ? (
                              <span className="font-semibold text-accent-text">
                                {t.v2Review.dueNow}
                              </span>
                            ) : (
                              <span className="text-ink-muted">
                                {interpolate(t.v2Review.dueIn, {
                                  interval: formatIntervalLabel(
                                    Math.max(0.01, daysUntilDue),
                                    locale
                                  ),
                                })}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditDialog(card)}
                                aria-label={t.v2Review.editCardAria}
                                title={t.v2Review.editCardAria}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCard(card.id)}
                                aria-label={t.v2Review.deleteCardAria}
                                title={t.v2Review.deleteCardAria}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-ink-muted transition-colors hover:bg-incorrect-bg hover:text-incorrect"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Add / Edit Card Native Dialog */}
      <dialog
        ref={dialogRef}
        onClose={() => {
          setDialogOpen(false);
          setEditingCard(null);
          setPreviewMode(false);
        }}
        aria-labelledby="add-card-dialog-title"
        className="w-full max-w-lg rounded-[10px] border border-border-subtle bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
      >
        <form
          onSubmit={(e) => void handleCreateOrUpdateCard(e)}
          className="p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="add-card-dialog-title"
                className="text-lg font-semibold text-ink"
              >
                {editingCard
                  ? t.v2Review.editDialogTitle
                  : t.v2Review.dialogTitle}
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {editingCard ? t.v2Review.editDialogDesc : t.v2Review.dialogDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={closeAddDialog}
              aria-label={t.v2Review.cancel}
              className="rounded-[5px] p-1 text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex justify-end">
            <div className="inline-flex rounded-[5px] border border-border-subtle bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className={cn(
                  'rounded-[4px] px-2.5 py-1 text-[11px] font-medium transition-colors',
                  !previewMode
                    ? 'bg-accent-solid text-white'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                {t.v2Review.editToggle}
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className={cn(
                  'rounded-[4px] px-2.5 py-1 text-[11px] font-medium transition-colors',
                  previewMode
                    ? 'bg-accent-solid text-white'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                {t.v2Review.previewToggle}
              </button>
            </div>
          </div>

          <div className="mt-3 space-y-3.5">
            <div>
              <label
                htmlFor="new-card-collection"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                {t.v2Review.fieldCollection}
              </label>
              <select
                id="new-card-collection"
                value={newCollectionId}
                onChange={(e) => setNewCollectionId(e.target.value)}
                required
                className="min-h-10 w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink focus:border-accent-solid focus:outline-none"
              >
                {collections.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-card-topic"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                {t.v2Review.fieldTopic}
              </label>
              <input
                id="new-card-topic"
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder={t.v2Review.fieldTopicPlaceholder}
                className="min-h-10 w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent-solid focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-card-front"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                {t.v2Review.fieldFront}
              </label>
              {previewMode ? (
                <div className="min-h-[84px] rounded-[6px] border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink">
                  <RichText text={newFront || '—'} />
                </div>
              ) : (
                <textarea
                  id="new-card-front"
                  rows={3}
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder={t.v2Review.fieldFrontPlaceholder}
                  required
                  className="w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent-solid focus:outline-none"
                />
              )}
            </div>

            <div>
              <label
                htmlFor="new-card-back"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                {t.v2Review.fieldBack}
              </label>
              {previewMode ? (
                <div className="min-h-[84px] rounded-[6px] border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink">
                  <RichText text={newBack || '—'} />
                </div>
              ) : (
                <textarea
                  id="new-card-back"
                  rows={3}
                  value={newBack}
                  onChange={(e) => setNewBack(e.target.value)}
                  placeholder={t.v2Review.fieldBackPlaceholder}
                  required
                  className="w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent-solid focus:outline-none"
                />
              )}
            </div>

            {formError && (
              <p className="text-xs font-medium text-incorrect">{formError}</p>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeAddDialog}
              className="min-h-9 rounded-[6px] border border-border-strong bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              {t.v2Review.cancel}
            </button>
            <button
              type="submit"
              disabled={savingCard}
              className="min-h-9 rounded-[6px] bg-accent-solid px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-50"
            >
              {savingCard
                ? t.v2Review.saving
                : editingCard
                  ? t.v2Review.saveChanges
                  : t.v2Review.saveCard}
            </button>
          </div>
        </form>
      </dialog>

      {/* Generate Flashcards Native Dialog */}
      <dialog
        ref={genDialogRef}
        onClose={() => {
          setGenDialogOpen(false);
          setGenError('');
          if (searchParams.get('generate')) {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('generate');
            setSearchParams(nextParams, { replace: true });
          }
        }}
        aria-labelledby="gen-cards-dialog-title"
        className="w-full max-w-2xl rounded-[10px] border border-border-subtle bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
      >
        <div className="flex max-h-[85vh] flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="gen-cards-dialog-title"
                className="flex items-center gap-2 text-lg font-semibold text-ink"
              >
                <Sparkles
                  className="h-4 w-4 text-accent-text"
                  aria-hidden="true"
                />
                <span>{t.v2Review.generateDialogTitle}</span>
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {genDrafts.length > 0
                  ? t.v2Review.generateDraftsHint
                  : t.v2Review.generateDialogDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={closeGenerateDialog}
              aria-label={t.v2Review.cancel}
              className="rounded-[5px] p-1 text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {genDrafts.length === 0 ? (
            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="gen-card-collection"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  {t.v2Review.fieldCollection}
                </label>
                <select
                  id="gen-card-collection"
                  value={genCollectionId}
                  onChange={(e) => setGenCollectionId(e.target.value)}
                  className="min-h-10 w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink focus:border-accent-solid focus:outline-none"
                >
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  {t.v2Review.generateCountLabel}
                </span>
                <div className="flex flex-wrap gap-2">
                  {[5, 8, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setGenCount(n)}
                      className={cn(
                        'min-h-9 min-w-14 rounded-[6px] border px-3 py-1.5 font-mono text-sm font-medium transition-colors',
                        genCount === n
                          ? 'border-accent-solid bg-accent-soft text-accent-text'
                          : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="gen-card-focus"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  {t.v2Review.generateFocusLabel}
                </label>
                <input
                  id="gen-card-focus"
                  type="text"
                  value={genFocus}
                  onChange={(e) => setGenFocus(e.target.value)}
                  placeholder={t.v2Review.generateFocusPlaceholder}
                  className="min-h-10 w-full rounded-[6px] border border-border-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent-solid focus:outline-none"
                />
              </div>

              {(!aiConfig?.aiConfigured ||
                collections.find((c) => c.id === genCollectionId)?.isDemo) && (
                <p className="rounded-[6px] border border-partial-border bg-partial-bg px-3 py-2 text-xs text-partial">
                  {t.v2Review.generateOfflineNote}
                </p>
              )}

              {genError && (
                <p className="text-xs font-medium text-incorrect">{genError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeGenerateDialog}
                  className="min-h-9 rounded-[6px] border border-border-strong bg-surface px-3.5 py-1.5 text-sm font-medium text-ink hover:bg-subtle"
                >
                  {t.v2Review.cancel}
                </button>
                <button
                  type="button"
                  disabled={genLoading || !genCollectionId}
                  onClick={() => void handleGenerateDrafts()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-[6px] bg-accent-solid px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-solid-hover disabled:opacity-50"
                >
                  {genLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{t.v2Review.generatingCards}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>{t.v2Review.generateStartButton}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                {genDrafts.map((draft, idx) => (
                  <div
                    key={draft.id}
                    className="space-y-2 rounded-[8px] border border-border-subtle bg-canvas p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={draft.topic}
                        onChange={(e) =>
                          updateDraftField(draft.id, 'topic', e.target.value)
                        }
                        aria-label={`${t.v2Review.fieldTopic} ${idx + 1}`}
                        placeholder={t.v2Review.fieldTopicPlaceholder}
                        className="min-h-8 flex-1 rounded-[5px] border border-border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink focus:border-accent-solid focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeDraft(draft.id)}
                        title={t.v2Review.removeDraftAria}
                        aria-label={t.v2Review.removeDraftAria}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-ink-muted hover:bg-incorrect-bg hover:text-incorrect"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={draft.front}
                      onChange={(e) =>
                        updateDraftField(draft.id, 'front', e.target.value)
                      }
                      aria-label={`${t.v2Review.fieldFront} ${idx + 1}`}
                      placeholder={t.v2Review.fieldFrontPlaceholder}
                      className="w-full rounded-[5px] border border-border-subtle bg-surface px-2.5 py-1.5 text-sm text-ink focus:border-accent-solid focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={draft.back}
                      onChange={(e) =>
                        updateDraftField(draft.id, 'back', e.target.value)
                      }
                      aria-label={`${t.v2Review.fieldBack} ${idx + 1}`}
                      placeholder={t.v2Review.fieldBackPlaceholder}
                      className="w-full rounded-[5px] border border-border-subtle bg-surface px-2.5 py-1.5 text-sm text-ink focus:border-accent-solid focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4">
                <button
                  type="button"
                  onClick={() => setGenDrafts([])}
                  disabled={genSaving}
                  className="min-h-9 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-50"
                >
                  {t.v2Review.generateAgain}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeGenerateDialog}
                    className="min-h-9 rounded-[6px] border border-border-strong bg-surface px-3.5 py-1.5 text-sm font-medium text-ink hover:bg-subtle"
                  >
                    {t.v2Review.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={
                      genSaving ||
                      genDrafts.filter((d) => d.front.trim() && d.back.trim())
                        .length === 0
                    }
                    onClick={() => void handleSaveDrafts()}
                    className="min-h-9 rounded-[6px] bg-accent-solid px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-solid-hover disabled:opacity-50"
                  >
                    {genSaving
                      ? t.v2Review.saving
                      : interpolate(t.v2Review.generateSaveAll, {
                          count: genDrafts.filter(
                            (d) => d.front.trim() && d.back.trim()
                          ).length,
                        })}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
