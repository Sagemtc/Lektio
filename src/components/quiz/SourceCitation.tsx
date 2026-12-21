import { BookOpen } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { RichText } from '@/components/RichText';
import type { SourceReference } from '@/lib/schemas/quiz';
import { cn } from '@/lib/utils';

interface SourceCitationProps {
  source: SourceReference;
  fallbackExcerpt?: string | null;
  compact?: boolean;
  className?: string;
}

export function SourceCitation({
  source,
  fallbackExcerpt,
  compact = false,
  className,
}: SourceCitationProps) {
  const { t } = useI18n();

  const sourceParts = [
    source.filename,
    source.page ? `p. ${source.page}` : null,
    source.section,
  ].filter(Boolean);

  const excerpt = source.excerpt?.trim() || null;
  const shownExcerpt = excerpt ?? fallbackExcerpt ?? null;

  if (sourceParts.length === 0 && !shownExcerpt) {
    return null;
  }

  if (compact) {
    return (
      <div
        className={cn(
          'rounded-[6px] border border-border-subtle bg-surface px-3 py-2 text-xs text-ink-secondary',
          className
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 font-mono">
            <BookOpen
              className="h-3.5 w-3.5 shrink-0 text-accent-text"
              aria-hidden="true"
            />
            <span className="truncate">
              {sourceParts.length > 0
                ? sourceParts.join(', ')
                : t.quiz.feedback.supportingPassage}
            </span>
          </div>
        </div>
        {shownExcerpt && (
          <details className="mt-1.5">
            <summary className="cursor-pointer font-sans text-[11px] font-medium text-accent-text hover:underline">
              {t.quiz.feedback.viewMatchingSection}
            </summary>
            <blockquote className="mt-1.5 border-l-2 border-accent-border bg-canvas/70 px-3 py-1.5 font-sans text-xs leading-relaxed text-ink-secondary">
              <RichText text={shownExcerpt} />
            </blockquote>
          </details>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-[6px] border border-border-subtle bg-surface px-3 py-2.5 text-xs text-ink-secondary',
        className
      )}
    >
      {sourceParts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <BookOpen
            className="h-3.5 w-3.5 shrink-0 text-accent-text"
            aria-hidden="true"
          />
          <span className="font-medium text-ink">
            {t.quiz.feedback.source}
          </span>
          <span>{sourceParts.join(', ')}</span>
        </div>
      )}

      {excerpt ? (
        <div className="mt-2">
          <p className="text-[11px] font-medium text-ink-muted">
            {t.quiz.feedback.supportingPassage}
          </p>
          <blockquote className="mt-1 border-l-2 border-accent-border bg-canvas/70 px-3 py-2 font-sans text-xs leading-relaxed text-ink-secondary">
            <RichText text={excerpt} />
          </blockquote>
        </div>
      ) : (
        fallbackExcerpt && (
          <details className="mt-2">
            <summary className="cursor-pointer font-sans text-xs font-medium text-accent-text hover:underline">
              {t.quiz.feedback.viewMatchingSection}
            </summary>
            <blockquote className="mt-1.5 border-l-2 border-border-strong bg-canvas/70 px-3 py-2 font-sans text-xs leading-relaxed text-ink-secondary">
              <RichText text={fallbackExcerpt} />
            </blockquote>
          </details>
        )
      )}
    </div>
  );
}
