import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  FileText,
  Layers,
  Loader2,
  MessageSquareText,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { SiteFooter } from '@/components/SiteFooter';
import { FeynmanCheckPanel } from '@/components/study/FeynmanCheckPanel';
import { StudyGuideView } from '@/components/study/StudyGuideView';
import { interpolate } from '@/lib/i18n';
import type { LearningCollection } from '@/lib/schemas/document';
import type { ReviewCard, StudyGuide } from '@/lib/schemas/mastery';
import type { QuizSession } from '@/lib/schemas/quiz';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import {
  computeCollectionReadiness,
  type TopicStatus,
} from '@/lib/study/readiness';
import { cn, formatBytes } from '@/lib/utils';

type HubTab = 'topics' | 'guide' | 'feynman' | 'materials';

const TAB_ORDER: HubTab[] = ['topics', 'guide', 'feynman', 'materials'];
const US_GRADES = ['A+', 'A', 'A-', 'B+', 'B'];
const DE_GRADES = ['1.0', '1.3', '1.7', '2.0', '2.3'];

function topicStatusBadgeClass(status: TopicStatus): string {
  switch (status) {
    case 'mastered':
      return 'border-correct-border bg-correct-bg text-correct';
    case 'shaky':
      return 'border-partial-border bg-partial-bg text-partial';
    case 'weak':
      return 'border-incorrect-border bg-incorrect-bg text-incorrect';
    case 'untested':
      return 'border-border-strong bg-subtle text-ink-secondary';
  }
}

function topicBarClass(status: TopicStatus): string {
  switch (status) {
    case 'mastered':
      return 'bg-correct';
    case 'shaky':
      return 'bg-partial';
    case 'weak':
      return 'bg-incorrect';
    case 'untested':
      return 'bg-border-strong';
  }
}

function computeQuizPercent(quiz: QuizSession): number | null {
  const results = Object.values(quiz.results);
  if (results.length === 0) return null;
  const total = results.reduce((sum, r) => sum + r.score, 0);
  return Math.round((total / quiz.questions.length) * 100);
}

export default function CollectionHubPage() {
  const { collectionId } = useParams<{ collectionId: string }>();
  const navigate = useNavigate();
  const { locale, t } = useI18n();

  const [collection, setCollection] = useState<LearningCollection | null>(null);
  const [quizzes, setQuizzes] = useState<QuizSession[]>([]);
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [studyGuide, setStudyGuide] = useState<StudyGuide | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<HubTab>('topics');
  const [notesDraft, setNotesDraft] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);

  const tabRefs = useRef<Partial<Record<HubTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (!collectionId) {
      return;
    }
    let active = true;
    Promise.all([
      storageRepo.getCollection(collectionId),
      storageRepo.listQuizzesByCollection(collectionId),
      storageRepo.listReviewCardsByCollection(collectionId),
      storageRepo.getStudyGuideByCollection(collectionId),
    ])
      .then(([col, qzs, crds, guide]) => {
        if (!active) return;
        setCollection(col ?? null);
        setQuizzes(qzs);
        setCards(crds);
        setStudyGuide(guide ?? null);
        setNotesDraft(col?.teacherNotes ?? '');
      })
      .catch(() => {
        if (!active) return;
        setCollection(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [collectionId]);

  useEffect(() => {
    document.title = collection
      ? `${collection.title} — ${t.v2Hub.title} · Lektio`
      : `${t.v2Hub.title} · Lektio`;
  }, [collection, t.v2Hub.title]);

  const readiness = useMemo(() => {
    if (!collection) return null;
    return computeCollectionReadiness(collection, quizzes, cards);
  }, [collection, quizzes, cards]);

  const persistCollectionPatch = async (
    patch: Partial<LearningCollection>
  ): Promise<void> => {
    if (!collection) return;
    const updated: LearningCollection = {
      ...collection,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    setCollection(updated);
    setSavingMeta(true);
    try {
      await storageRepo.saveCollection(updated);
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!collection) return;
    setSavingNotes(true);
    setNotesSaved(false);
    try {
      const updated: LearningCollection = {
        ...collection,
        teacherNotes: notesDraft.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      await storageRepo.saveCollection(updated);
      setCollection(updated);
      setNotesSaved(true);
      window.setTimeout(() => setNotesSaved(false), 1800);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    tab: HubTab
  ) => {
    const idx = TAB_ORDER.indexOf(tab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
      setActiveTab(next);
      tabRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
      setActiveTab(prev);
      tabRefs.current[prev]?.focus();
    }
  };

  const handleNextBestAction = () => {
    if (!collection || !readiness) return;
    const action = readiness.nextBestAction;
    switch (action.type) {
      case 'review_due':
        navigate(`/review?collectionId=${encodeURIComponent(collection.id)}`);
        break;
      case 'drill_weak':
      case 'cover_untested': {
        const focus = action.targetTopics?.[0];
        const query = new URLSearchParams({ collectionId: collection.id });
        if (focus) query.set('focus', focus);
        navigate(`/new?${query.toString()}`);
        break;
      }
      case 'take_exam':
        navigate(
          `/new?collectionId=${encodeURIComponent(collection.id)}&mode=exam`
        );
        break;
      case 'generate_guide':
        setActiveTab('guide');
        break;
      case 'maintain':
        navigate(`/new?collectionId=${encodeURIComponent(collection.id)}`);
        break;
    }
  };

  const localizedNextAction = (): { label: string; detail: string } => {
    if (!readiness) {
      return { label: t.v2Hub.newQuiz, detail: '' };
    }
    const action = readiness.nextBestAction;
    if (locale !== 'de') {
      return { label: action.label, detail: action.detail };
    }
    switch (action.type) {
      case 'review_due':
        return {
          label:
            readiness.dueCardsCount === 1
              ? '1 fällige Karte wiederholen'
              : `${readiness.dueCardsCount} fällige Karten wiederholen`,
          detail:
            'Bearbeite geplante FSRS-Wiederholungen, um den Stoff langfristig zu festigen.',
        };
      case 'drill_weak':
        return {
          label: action.targetTopics?.[0]
            ? `Schwaches Thema üben: ${action.targetTopics[0]}`
            : 'Schwache Themen gezielt üben',
          detail:
            'Konzentriere dich auf Themen unter 75 %, um schnell Punkte zu gewinnen.',
        };
      case 'cover_untested':
        return {
          label: action.targetTopics?.[0]
            ? `Ungetestete Lücke schließen: ${action.targetTopics[0]}`
            : 'Ungetestete Themen abdecken',
          detail:
            'Schließe blinde Flecken, damit dich in der Prüfung nichts überrascht.',
        };
      case 'take_exam':
        return {
          label: 'Prüfungssimulation starten',
          detail:
            'Teste dein Wissen im zeitbegrenzten Prüfungsmodus unter realistischen Bedingungen.',
        };
      case 'generate_guide':
        return {
          label: 'Lernleitfaden erstellen',
          detail:
            'Erstelle eine kompakte Übersicht mit Formeln, Stolperfallen und Quellen.',
        };
      case 'maintain':
        return {
          label: '1,0-Niveau halten',
          detail:
            'Mache eine kurze Auffrischungsrunde, um deine starke Vorbereitung zu sichern.',
        };
    }
  };

  const actionButtonLabel = (): string => {
    if (!readiness) return t.v2Hub.newQuiz;
    switch (readiness.nextBestAction.type) {
      case 'review_due':
        return t.v2Hub.actionReviewDue;
      case 'drill_weak':
        return t.v2Hub.actionDrillWeak;
      case 'cover_untested':
        return t.v2Hub.actionCoverUntested;
      case 'take_exam':
        return t.v2Hub.actionTakeExam;
      case 'generate_guide':
        return t.v2Hub.actionOpenGuide;
      case 'maintain':
        return t.v2Hub.actionMaintain;
    }
  };

  const statusLabel = (status: TopicStatus): string => {
    switch (status) {
      case 'mastered':
        return t.v2Hub.statusMastered;
      case 'shaky':
        return t.v2Hub.statusShaky;
      case 'weak':
        return t.v2Hub.statusWeak;
      case 'untested':
        return t.v2Hub.statusUntested;
    }
  };

  const gradeOptions = locale === 'de' ? DE_GRADES : US_GRADES;

  if (collectionId && loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-8 text-ink-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
        <span className="text-sm">{t.common.loading}</span>
      </div>
    );
  }

  if (!collection || !readiness) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
        <h1 className="text-xl font-semibold text-ink">
          {t.v2Hub.notFoundTitle}
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          {t.v2Hub.notFoundBody}
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.v2Hub.backToDashboard}</span>
        </Link>
      </div>
    );
  }

  const predictedGrade =
    locale === 'de' ? readiness.predictedGradeDe : readiness.predictedGradeEn;

  const daysBadge =
    readiness.daysUntilExam === null
      ? null
      : readiness.daysUntilExam === 0
        ? t.v2Hub.examToday
        : readiness.daysUntilExam > 0
          ? interpolate(t.v2Hub.daysRemaining, { days: readiness.daysUntilExam })
          : interpolate(t.v2Hub.examPast, {
              days: Math.abs(readiness.daysUntilExam),
            });

  const totalErrorTags =
    readiness.errorPatterns.conceptual +
    readiness.errorPatterns.memory +
    readiness.errorPatterns.careless;

  const tabMeta: Array<{ id: HubTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'topics',
      label: t.v2Hub.topicsTab,
      icon: <Layers className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'guide',
      label: t.v2Hub.studyGuideTab,
      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'feynman',
      label: t.v2Hub.feynmanTab,
      icon: <MessageSquareText className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'materials',
      label: t.v2Hub.materialsTab,
      icon: <FileText className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-5xl flex-1 px-5 py-7 sm:px-8">
        {/* Header */}
        <header className="space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.v2Hub.backToDashboard}</span>
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-ink">
                  {collection.title}
                </h1>
                {daysBadge && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium',
                      readiness.daysUntilExam !== null &&
                        readiness.daysUntilExam <= 7 &&
                        readiness.daysUntilExam >= 0
                        ? 'border-partial-border bg-partial-bg text-partial'
                        : 'border-accent-border bg-accent-soft text-accent-text'
                    )}
                  >
                    <Calendar className="h-3 w-3" aria-hidden="true" />
                    {daysBadge}
                  </span>
                )}
              </div>
              {collection.description && (
                <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
                  {collection.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/review?collectionId=${encodeURIComponent(collection.id)}&generate=1`}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-accent-border bg-accent-soft px-3 py-2 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.v2Review.generateCards}</span>
              </Link>
              <Link
                to={`/review?collectionId=${encodeURIComponent(collection.id)}`}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:border-border-strong"
              >
                <RotateCcw className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <span>
                  {readiness.dueCardsCount > 0
                    ? interpolate(t.v2Hub.reviewDue, {
                        count: readiness.dueCardsCount,
                      })
                    : t.v2Hub.reviewCards}
                </span>
              </Link>
              <Link
                to={`/new?collectionId=${encodeURIComponent(collection.id)}`}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-accent-solid px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.v2Hub.newQuiz}</span>
              </Link>
            </div>
          </div>

          {/* Exam Date & Target Grade controls */}
          <div className="flex flex-wrap items-end gap-4 rounded-[10px] border border-border-subtle bg-surface px-4 py-3">
            <label className="block">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {t.v2Hub.examDateLabel}
              </span>
              <input
                type="date"
                value={collection.examDate ?? ''}
                onChange={(e) =>
                  void persistCollectionPatch({
                    examDate: e.target.value || undefined,
                  })
                }
                className="mt-1 rounded-[6px] border border-border-subtle bg-canvas px-2.5 py-1.5 text-sm text-ink focus:border-accent-border focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                <Target className="h-3 w-3" aria-hidden="true" />
                {t.v2Hub.targetGradeLabel}
              </span>
              <select
                value={collection.targetGrade ?? ''}
                onChange={(e) =>
                  void persistCollectionPatch({
                    targetGrade: e.target.value || undefined,
                  })
                }
                className="mt-1 rounded-[6px] border border-border-subtle bg-canvas px-2.5 py-1.5 text-sm text-ink focus:border-accent-border focus:outline-none"
              >
                <option value="">{t.v2Hub.noTargetGrade}</option>
                {gradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            {savingMeta && (
              <span className="pb-1.5 text-xs text-ink-muted">
                {t.v2Hub.saving}
              </span>
            )}
          </div>
        </header>

        {/* Readiness Hero Card */}
        <section
          aria-label={t.v2Hub.readinessLabel}
          className="mt-6 rounded-[12px] border border-border-subtle bg-surface p-5 sm:p-6"
        >
          <div className="grid gap-6 md:grid-cols-[auto_1fr]">
            {/* Score + Predicted Grade */}
            <div className="flex items-center gap-5 md:flex-col md:items-start md:justify-center md:border-r md:border-border-subtle md:pr-8">
              <div>
                <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  {t.v2Hub.readinessLabel}
                </p>
                <p className="mt-1 font-mono text-4xl font-bold tracking-tight text-ink">
                  {readiness.readinessScore}%
                </p>
              </div>
              <div className="rounded-[8px] border border-accent-border bg-accent-soft px-3 py-1.5">
                <p className="text-[11px] font-medium text-accent-text">
                  {t.v2Hub.predictedGrade}
                </p>
                <p className="font-mono text-xl font-bold text-accent-text">
                  {predictedGrade}
                </p>
              </div>
            </div>

            {/* Sub-bars + Calibration */}
            <div className="space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                {[
                  { label: t.v2Hub.subBarMastery, value: readiness.masteryScore },
                  {
                    label: t.v2Hub.subBarCoverage,
                    value: readiness.coverageScore,
                  },
                  {
                    label: t.v2Hub.subBarRetention,
                    value: readiness.retentionScore,
                  },
                  { label: t.v2Hub.subBarExamPrep, value: readiness.examBonus },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-secondary">
                        {bar.label}
                      </span>
                      <span className="font-mono font-semibold text-ink">
                        {bar.value}%
                      </span>
                    </div>
                    <div
                      className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-subtle"
                      role="progressbar"
                      aria-valuenow={bar.value}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={bar.label}
                    >
                      <div
                        className="h-full rounded-full bg-accent-solid transition-all"
                        style={{ width: `${bar.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-subtle pt-3 text-xs text-ink-secondary">
                <span>
                  {t.v2Hub.calibrationLabel}:{' '}
                  <strong className="font-mono text-ink">
                    {readiness.calibrationScore}%
                  </strong>
                </span>
                <span>
                  {t.v2Hub.confidentMistakesLabel}:{' '}
                  <strong
                    className={cn(
                      'font-mono',
                      readiness.confidentMistakesCount > 0
                        ? 'text-incorrect'
                        : 'text-ink'
                    )}
                  >
                    {readiness.confidentMistakesCount}
                  </strong>
                </span>
                <span>
                  {t.v2Hub.luckyGuessesLabel}:{' '}
                  <strong className="font-mono text-ink">
                    {readiness.luckyGuessesCount}
                  </strong>
                </span>
                {totalErrorTags > 0 && (
                  <span>
                    {t.v2Hub.errorPatternsLabel}:{' '}
                    <span className="font-mono text-ink">
                      {t.v2Hub.errorConceptual} {readiness.errorPatterns.conceptual}
                      {' · '}
                      {t.v2Hub.errorMemory} {readiness.errorPatterns.memory}
                      {' · '}
                      {t.v2Hub.errorCareless} {readiness.errorPatterns.careless}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Next Best Action Banner */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-accent-border bg-accent-soft/70 px-4 py-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <Zap
                className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wide text-accent-text uppercase">
                  {t.v2Hub.nextBestActionLabel}
                </p>
                <p className="text-sm font-semibold text-ink">
                  {localizedNextAction().label}
                </p>
                <p className="text-xs text-ink-secondary">
                  {localizedNextAction().detail}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleNextBestAction}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-accent-solid px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-solid-hover"
            >
              <span>{actionButtonLabel()}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Accessible Tabs */}
        <div
          role="tablist"
          aria-label={t.v2Hub.tabsAriaLabel}
          className="mt-6 flex gap-1 overflow-x-auto border-b border-border-subtle"
        >
          {tabMeta.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`hub-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`hub-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none',
                  selected
                    ? 'border-accent-solid text-accent-text'
                    : 'border-transparent text-ink-muted hover:text-ink'
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Panels */}
        <div className="mt-5">
          {activeTab === 'topics' && (
            <div
              id="hub-panel-topics"
              role="tabpanel"
              aria-labelledby="hub-tab-topics"
              className="space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {t.v2Hub.topicsHeading}
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary">
                  {t.v2Hub.topicsSubheading}
                </p>
              </div>

              {readiness.untestedTopics.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-[8px] border border-partial-border bg-partial-bg/70 px-4 py-3 text-sm">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-partial"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-partial">
                      {interpolate(t.v2Hub.untestedAlertTitle, {
                        count: readiness.untestedTopics.length,
                      })}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {t.v2Hub.untestedAlertBody}
                    </p>
                  </div>
                </div>
              )}

              {readiness.topicMastery.length === 0 ? (
                <div className="rounded-[10px] border border-border-subtle bg-surface p-8 text-center text-sm text-ink-secondary">
                  {t.v2Hub.noTopicsYet}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {readiness.topicMastery.map((item) => (
                    <div
                      key={item.topic}
                      className={cn(
                        'flex flex-col justify-between rounded-[10px] border bg-surface p-4',
                        item.status === 'untested'
                          ? 'border-dashed border-border-strong'
                          : 'border-border-subtle'
                      )}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-ink">
                            {item.topic}
                          </h3>
                          <span
                            className={cn(
                              'shrink-0 rounded-[5px] border px-2 py-0.5 text-[11px] font-semibold',
                              topicStatusBadgeClass(item.status)
                            )}
                          >
                            {statusLabel(item.status)}
                          </span>
                        </div>

                        <div
                          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-subtle"
                          role="progressbar"
                          aria-valuenow={item.status === 'untested' ? 0 : item.accuracy}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={item.topic}
                        >
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              topicBarClass(item.status)
                            )}
                            style={{
                              width: `${item.status === 'untested' ? 0 : item.accuracy}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.attempts > 0 ? (
                            <>
                              <span className="font-mono font-medium text-ink-secondary">
                                {interpolate(t.v2Hub.accuracyLabel, {
                                  accuracy: item.accuracy,
                                })}
                              </span>
                              <span>·</span>
                              <span>
                                {item.attempts === 1
                                  ? t.v2Hub.attemptLabel
                                  : interpolate(t.v2Hub.attemptsLabel, {
                                      count: item.attempts,
                                    })}
                              </span>
                            </>
                          ) : (
                            <span>{t.v2Hub.statusUntested}</span>
                          )}
                          {item.dueCount > 0 && (
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] font-medium text-accent-text">
                              {interpolate(t.v2Hub.dueCountBadge, {
                                count: item.dueCount,
                              })}
                            </span>
                          )}
                        </div>

                        <Link
                          to={`/new?collectionId=${encodeURIComponent(collection.id)}&focus=${encodeURIComponent(item.topic)}`}
                          className="inline-flex items-center gap-1 rounded-[5px] border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-accent-border hover:text-accent-text"
                        >
                          <span>{t.v2Hub.drillButton}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'guide' && (
            <div
              id="hub-panel-guide"
              role="tabpanel"
              aria-labelledby="hub-tab-guide"
            >
              <StudyGuideView
                collection={collection}
                studyGuide={studyGuide}
                onGuideChange={setStudyGuide}
              />
            </div>
          )}

          {activeTab === 'feynman' && (
            <div
              id="hub-panel-feynman"
              role="tabpanel"
              aria-labelledby="hub-tab-feynman"
            >
              <FeynmanCheckPanel
                collection={collection}
                topicMastery={readiness.topicMastery}
              />
            </div>
          )}

          {activeTab === 'materials' && (
            <div
              id="hub-panel-materials"
              role="tabpanel"
              aria-labelledby="hub-tab-materials"
              className="space-y-6"
            >
              {/* Teacher Notes */}
              <section className="rounded-[10px] border border-border-subtle bg-surface p-5">
                <h2 className="text-base font-semibold text-ink">
                  {t.v2Hub.teacherNotesHeading}
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  {t.v2Hub.teacherNotesHint}
                </p>
                <textarea
                  rows={4}
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    if (notesSaved) setNotesSaved(false);
                  }}
                  placeholder={t.v2Hub.teacherNotesPlaceholder}
                  className="mt-3 w-full rounded-[8px] border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-accent-border focus:outline-none"
                />
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-60"
                  >
                    {savingNotes ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : notesSaved ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {notesSaved ? t.v2Hub.saved : t.v2Hub.saveNotes}
                    </span>
                  </button>
                </div>
              </section>

              {/* Source Documents */}
              <section className="space-y-3">
                <h2 className="text-base font-semibold text-ink">
                  {t.v2Hub.materialsHeading}
                </h2>
                {collection.documents.length === 0 ? (
                  <div className="rounded-[10px] border border-border-subtle bg-surface p-6 text-sm text-ink-secondary">
                    {t.v2Hub.materialsEmpty}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {collection.documents.map((doc) => (
                      <details
                        key={doc.id}
                        className="rounded-[10px] border border-border-subtle bg-surface"
                      >
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-ink">
                          <span className="flex items-center gap-2 font-mono">
                            <FileText
                              className="h-4 w-4 shrink-0 text-accent-text"
                              aria-hidden="true"
                            />
                            <span>{doc.filename}</span>
                          </span>
                          <span className="text-xs text-ink-muted">
                            {formatBytes(doc.sizeBytes)} ·{' '}
                            {interpolate(t.v2Hub.sectionsCount, {
                              count: doc.sections.length,
                            })}
                          </span>
                        </summary>
                        <div className="space-y-3 border-t border-border-subtle px-4 py-3">
                          {doc.sections.map((section) => (
                            <div
                              key={section.id}
                              className="rounded-[8px] border border-border-subtle bg-canvas/60 p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-ink">
                                  {section.heading || doc.filename}
                                </span>
                                {section.page && (
                                  <span className="font-mono text-ink-muted">
                                    {interpolate(t.v2Hub.pagePrefix, {
                                      page: section.page,
                                    })}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                                <RichText
                                  text={
                                    section.content.length > 600
                                      ? `${section.content.slice(0, 600)}…`
                                      : section.content
                                  }
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                )}
              </section>

              {/* Quiz History */}
              <section className="space-y-3">
                <h2 className="text-base font-semibold text-ink">
                  {t.v2Hub.historyHeading}
                </h2>
                {quizzes.length === 0 ? (
                  <div className="rounded-[10px] border border-border-subtle bg-surface p-6 text-sm text-ink-secondary">
                    {t.v2Hub.historyEmpty}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {quizzes.map((quiz) => {
                      const pct = computeQuizPercent(quiz);
                      const isCompleted = quiz.status === 'completed';
                      return (
                        <div
                          key={quiz.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border-subtle bg-surface px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-semibold text-ink">
                                {quiz.title}
                              </span>
                              <span className="rounded border border-border-subtle bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                                {quiz.mode === 'exam'
                                  ? t.v2Hub.historyExamBadge
                                  : t.v2Hub.historyPracticeBadge}
                              </span>
                              <span
                                className={cn(
                                  'rounded border px-1.5 py-0.5 text-[11px] font-medium',
                                  isCompleted
                                    ? 'border-correct-border bg-correct-bg text-correct'
                                    : 'border-partial-border bg-partial-bg text-partial'
                                )}
                              >
                                {isCompleted
                                  ? t.v2Hub.historyCompleted
                                  : t.v2Hub.historyInProgress}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {new Date(quiz.updatedAt).toLocaleDateString(
                                locale === 'de' ? 'de-DE' : 'en-US'
                              )}{' '}
                              · {quiz.questions.length} {t.common.questions}
                              {pct !== null && (
                                <>
                                  {' · '}
                                  <span className="font-mono font-medium text-ink-secondary">
                                    {interpolate(t.v2Hub.historyScore, {
                                      score: pct,
                                    })}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                          <Link
                            to={
                              isCompleted
                                ? `/quiz/${quiz.id}/results`
                                : `/quiz/${quiz.id}`
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent-border hover:text-accent-text"
                          >
                            <span>
                              {isCompleted
                                ? t.v2Hub.historyViewResults
                                : t.v2Hub.historyResume}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
