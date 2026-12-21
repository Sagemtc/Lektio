import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';
import { useAiAccount, useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { demoEvaluateFeynman } from '@/lib/demo/mastery-demo';
import type { LearningCollection } from '@/lib/schemas/document';
import type {
  FeynmanCheckResponse,
  FeynmanVerdict,
} from '@/lib/schemas/mastery';
import type { TopicMasteryItem } from '@/lib/study/readiness';
import { evaluateFeynmanExplanation } from '@/lib/tauri/commands';
import { cn } from '@/lib/utils';

interface FeynmanCheckPanelProps {
  collection: LearningCollection;
  topicMastery: TopicMasteryItem[];
}

function getReferenceExcerpt(
  collection: LearningCollection,
  topic: string
): string | undefined {
  const needle = topic.toLowerCase();
  for (const doc of collection.documents) {
    const match = doc.sections.find(
      (s) =>
        s.heading?.toLowerCase().includes(needle) ||
        s.content.toLowerCase().includes(needle)
    );
    if (match) {
      return match.content.slice(0, 600).trim();
    }
  }
  return undefined;
}

function verdictStyle(verdict: FeynmanVerdict): string {
  switch (verdict) {
    case 'mastered':
      return 'border-correct-border bg-correct-bg text-correct';
    case 'almost':
      return 'border-partial-border bg-partial-bg text-partial';
    case 'needs_work':
      return 'border-incorrect-border bg-incorrect-bg text-incorrect';
  }
}

export function FeynmanCheckPanel({
  collection,
  topicMastery,
}: FeynmanCheckPanelProps) {
  const { locale, t } = useI18n();
  const { aiConfig } = useAiAccount();

  const topics = useMemo(() => {
    const set = new Set<string>();
    for (const tm of topicMastery) set.add(tm.topic);
    for (const topic of collection.topics) {
      if (topic.trim()) set.add(topic.trim());
    }
    return Array.from(set);
  }, [topicMastery, collection.topics]);

  const defaultTopic = useMemo(() => {
    const weak = topicMastery
      .filter((tm) => tm.status === 'weak' || tm.status === 'shaky')
      .sort((a, b) => a.accuracy - b.accuracy);
    if (weak.length > 0) return weak[0].topic;
    return topics[0] ?? '';
  }, [topicMastery, topics]);

  const [selectedTopic, setSelectedTopic] = useState(defaultTopic);
  const [explanation, setExplanation] = useState('');
  const [result, setResult] = useState<FeynmanCheckResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveTopic = topics.includes(selectedTopic)
    ? selectedTopic
    : defaultTopic;
  const canUseAi = Boolean(aiConfig?.aiConfigured && !collection.isDemo);

  const handleEvaluate = async () => {
    const trimmed = explanation.trim();
    if (!effectiveTopic) return;
    if (trimmed.length < 10) {
      setError(t.v2Hub.feynmanMinLength);
      return;
    }

    setLoading(true);
    setError(null);
    const req = {
      collectionTitle: collection.title,
      topic: effectiveTopic,
      explanation: trimmed,
      referenceExcerpt: getReferenceExcerpt(collection, effectiveTopic),
      language: locale,
    };

    try {
      const response = canUseAi
        ? await evaluateFeynmanExplanation(req)
        : demoEvaluateFeynman(req);
      setResult(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unexpected error evaluating explanation.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setExplanation('');
    setResult(null);
    setError(null);
  };

  const verdictLabel = (verdict: FeynmanVerdict): string => {
    switch (verdict) {
      case 'mastered':
        return t.v2Hub.feynmanVerdictMastered;
      case 'almost':
        return t.v2Hub.feynmanVerdictAlmost;
      case 'needs_work':
        return t.v2Hub.feynmanVerdictNeedsWork;
    }
  };

  if (topics.length === 0) {
    return (
      <div className="rounded-[10px] border border-border-subtle bg-surface p-8 text-center">
        <MessageSquareText
          className="mx-auto h-6 w-6 text-ink-muted"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm text-ink-secondary">
          {t.v2Hub.feynmanEmptyTopics}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[10px] border border-border-subtle bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-ink">
              {t.v2Hub.feynmanTitle}
            </h3>
            <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
              {t.v2Hub.feynmanSubtitle}
            </p>
          </div>
          {!canUseAi && (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-partial-border bg-partial-bg px-2.5 py-1 text-xs font-medium text-partial">
              <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.common.demoMode}</span>
            </span>
          )}
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="feynman-topic-select"
              className="block text-xs font-semibold tracking-wide text-ink-muted uppercase"
            >
              {t.v2Hub.feynmanTopicLabel}
            </label>
            <select
              id="feynman-topic-select"
              value={effectiveTopic}
              onChange={(e) => {
                setSelectedTopic(e.target.value);
                setResult(null);
                setError(null);
              }}
              className="mt-1.5 w-full rounded-[6px] border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink focus:border-accent-border focus:outline-none sm:max-w-md"
            >
              {topics.map((topic) => {
                const stat = topicMastery.find((tm) => tm.topic === topic);
                const suffix =
                  stat && stat.attempts > 0 ? ` (${stat.accuracy}%)` : '';
                return (
                  <option key={topic} value={topic}>
                    {topic}
                    {suffix}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label
              htmlFor="feynman-explanation-input"
              className="block text-xs font-semibold tracking-wide text-ink-muted uppercase"
            >
              {t.v2Hub.feynmanExplanationLabel}
            </label>
            <textarea
              id="feynman-explanation-input"
              rows={5}
              value={explanation}
              onChange={(e) => {
                setExplanation(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t.v2Hub.feynmanPlaceholder}
              className="mt-1.5 w-full rounded-[8px] border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-accent-border focus:outline-none"
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              {t.v2Hub.feynmanPromptHint}
            </p>
            {!canUseAi && (
              <p className="mt-1 text-xs text-partial">
                {t.v2Hub.feynmanOfflineHint}
              </p>
            )}
          </div>

          {error && (
            <p className="rounded-[6px] border border-incorrect-border bg-incorrect-bg px-3 py-2 text-xs text-incorrect">
              {t.v2Hub.feynmanErrorPrefix} {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEvaluate}
              disabled={loading || !explanation.trim()}
              className="inline-flex items-center gap-2 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {loading
                  ? t.v2Hub.feynmanEvaluating
                  : t.v2Hub.feynmanEvaluateButton}
              </span>
            </button>
            {(explanation || result) && (
              <button
                type="button"
                onClick={handleClear}
                className="rounded-[6px] border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
              >
                {t.v2Hub.feynmanClearButton}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Card */}
      {result && (
        <div className="space-y-4 rounded-[10px] border border-border-subtle bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs font-semibold tracking-wide text-ink-muted uppercase">
                <span>{t.v2Hub.feynmanClarityScore}</span>
                <span className="font-mono text-sm font-bold text-ink">
                  {Math.round(result.clarityScore)}%
                </span>
              </div>
              <div
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-subtle"
                role="progressbar"
                aria-valuenow={Math.round(result.clarityScore)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t.v2Hub.feynmanClarityScore}
              >
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    result.verdict === 'mastered'
                      ? 'bg-correct'
                      : result.verdict === 'almost'
                        ? 'bg-partial'
                        : 'bg-incorrect'
                  )}
                  style={{ width: `${Math.min(100, Math.max(0, result.clarityScore))}%` }}
                />
              </div>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1 text-xs font-semibold',
                verdictStyle(result.verdict)
              )}
            >
              {verdictLabel(result.verdict)}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {result.strengths.length > 0 && (
              <div className="rounded-[8px] border border-correct-border bg-correct-bg/60 p-3.5">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-correct uppercase">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.v2Hub.feynmanStrengths}</span>
                </h4>
                <ul className="mt-2 space-y-1.5 pl-4 text-sm text-ink list-disc">
                  {result.strengths.map((s, i) => (
                    <li key={i}>
                      <RichText text={s} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.missingOrInaccurate.length > 0 && (
              <div className="rounded-[8px] border border-partial-border bg-partial-bg/60 p-3.5">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-partial uppercase">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.v2Hub.feynmanMissing}</span>
                </h4>
                <ul className="mt-2 space-y-1.5 pl-4 text-sm text-ink list-disc">
                  {result.missingOrInaccurate.map((m, i) => (
                    <li key={i}>
                      <RichText text={m} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {result.nextStepTip && (
            <div className="flex items-start gap-2.5 rounded-[8px] border border-accent-border bg-accent-soft/60 px-3.5 py-3 text-sm text-ink">
              <Lightbulb
                className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold tracking-wide text-accent-text uppercase">
                  {t.v2Hub.feynmanNextStep}
                </p>
                <div className="mt-0.5">
                  <RichText text={result.nextStepTip} inline />
                </div>
              </div>
            </div>
          )}

          {result.refinedExplanation && (
            <div className="rounded-[8px] border border-border-subtle bg-canvas/80 p-4">
              <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                {t.v2Hub.feynmanRefined}
              </p>
              <div className="mt-2 text-sm leading-relaxed text-ink">
                <RichText text={result.refinedExplanation} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
