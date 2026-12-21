import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  FlaskConical,
  Loader2,
  RefreshCw,
  Sigma,
  Sparkles,
} from 'lucide-react';
import { useAiAccount, useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import { SourceCitation } from '@/components/quiz/SourceCitation';
import { createDemoStudyGuide } from '@/lib/demo/mastery-demo';
import type { LearningCollection } from '@/lib/schemas/document';
import type { StudyGuide } from '@/lib/schemas/mastery';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import { studyGuideToMarkdown } from '@/lib/study/readiness';
import { generateStudyGuide } from '@/lib/tauri/commands';

interface StudyGuideViewProps {
  collection: LearningCollection;
  studyGuide: StudyGuide | null;
  onGuideChange: (guide: StudyGuide) => void;
}

export function StudyGuideView({
  collection,
  studyGuide,
  onGuideChange,
}: StudyGuideViewProps) {
  const { locale, t } = useI18n();
  const { aiConfig } = useAiAccount();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const canUseAi = Boolean(aiConfig?.aiConfigured && !collection.isDemo);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const nextGuide = canUseAi
        ? await generateStudyGuide({
            collectionId: collection.id,
            collectionTitle: collection.title,
            documents: collection.documents,
            studyPrompt: collection.studyPrompt,
            teacherNotes: collection.teacherNotes,
            focusTopics: collection.topics,
            language: locale,
          })
        : createDemoStudyGuide(collection, locale);

      await storageRepo.saveStudyGuide(nextGuide);
      onGuideChange(nextGuide);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unexpected error generating guide.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!studyGuide) return;
    const md = studyGuideToMarkdown(studyGuide);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleDownloadMarkdown = () => {
    if (!studyGuide) return;
    const md = studyGuideToMarkdown(studyGuide);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = collection.title
      .toLowerCase()
      .replace(/[^a-z0-9äöüß]+/gi, '-')
      .replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug || 'study-guide'}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  if (!studyGuide) {
    return (
      <div className="rounded-[10px] border border-border-subtle bg-surface p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-accent-border bg-accent-soft text-accent-text">
          <BookOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-ink">
          {t.v2Hub.guideEmptyTitle}
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-secondary">
          {t.v2Hub.guideEmptyBody}
        </p>
        {!canUseAi && (
          <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-[6px] border border-partial-border bg-partial-bg px-3 py-1.5 text-xs text-partial">
            <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.v2Hub.guideOfflineHint}</span>
          </p>
        )}
        {error && (
          <p className="mx-auto mt-3 max-w-md rounded-[6px] border border-incorrect-border bg-incorrect-bg px-3 py-2 text-xs text-incorrect">
            {t.v2Hub.guideErrorPrefix} {error}
          </p>
        )}
        <div className="mt-5">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-60"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {generating ? t.v2Hub.generatingGuide : t.v2Hub.generateGuide}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border-subtle bg-surface px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-ink">
            {studyGuide.title}
          </h3>
          <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            {studyGuide.generatedBy === 'gemini' ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                <span>{t.v2Hub.guideGeneratedByAi}</span>
              </>
            ) : (
              <>
                <FlaskConical className="h-3.5 w-3.5 text-partial" aria-hidden="true" />
                <span>{t.v2Hub.guideGeneratedOffline}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-correct" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? t.v2Hub.copiedMarkdown : t.v2Hub.copyMarkdown}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.v2Hub.downloadMarkdown}</span>
          </button>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-accent-solid px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-60"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {generating ? t.v2Hub.generatingGuide : t.v2Hub.regenerateGuide}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-[6px] border border-incorrect-border bg-incorrect-bg px-3 py-2 text-xs text-incorrect">
          {t.v2Hub.guideErrorPrefix} {error}
        </p>
      )}

      {/* Executive Summary */}
      <section className="rounded-[10px] border border-accent-border bg-accent-soft/60 p-5">
        <h4 className="text-xs font-semibold tracking-wide text-accent-text uppercase">
          {t.v2Hub.guideExecutiveSummary}
        </h4>
        <div className="mt-2 text-sm leading-relaxed text-ink">
          <RichText text={studyGuide.executiveSummary} />
        </div>
      </section>

      {/* Sections */}
      <div className="space-y-4">
        {studyGuide.sections.map((section, idx) => (
          <section
            key={`${section.heading}-${idx}`}
            className="rounded-[10px] border border-border-subtle bg-surface p-5"
          >
            <h4 className="text-base font-semibold text-ink">
              {section.heading}
            </h4>

            {section.keyPoints.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  {t.v2Hub.guideKeyPoints}
                </p>
                <ul className="mt-2 space-y-1.5 pl-5 text-sm text-ink-secondary list-disc">
                  {section.keyPoints.map((kp, i) => (
                    <li key={i} className="leading-relaxed">
                      <RichText text={kp} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {section.formulasOrRules.length > 0 && (
              <div className="mt-4 rounded-[8px] border border-border-subtle bg-subtle/60 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink uppercase">
                  <Sigma className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                  <span>{t.v2Hub.guideFormulas}</span>
                </p>
                <ul className="mt-2 space-y-2 text-sm text-ink">
                  {section.formulasOrRules.map((f, i) => (
                    <li key={i} className="overflow-x-auto">
                      <RichText text={f} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {section.commonPitfalls.length > 0 && (
              <div className="mt-4 rounded-[8px] border border-partial-border bg-partial-bg/60 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-partial uppercase">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.v2Hub.guidePitfalls}</span>
                </p>
                <ul className="mt-2 space-y-1.5 pl-5 text-sm text-ink list-disc">
                  {section.commonPitfalls.map((pitfall, i) => (
                    <li key={i} className="leading-relaxed">
                      <RichText text={pitfall} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {section.source && (
              <div className="mt-4">
                <SourceCitation source={section.source} compact />
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Quick Glossary */}
      {studyGuide.quickGlossary.length > 0 && (
        <section className="rounded-[10px] border border-border-subtle bg-surface p-5">
          <h4 className="text-sm font-semibold text-ink">
            {t.v2Hub.guideGlossary}
          </h4>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {studyGuide.quickGlossary.map((item, i) => (
              <div
                key={`${item.term}-${i}`}
                className="rounded-[8px] border border-border-subtle bg-canvas/70 px-3.5 py-2.5"
              >
                <dt className="text-sm font-semibold text-ink">
                  <RichText text={item.term} inline />
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  <RichText text={item.definition} inline />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
