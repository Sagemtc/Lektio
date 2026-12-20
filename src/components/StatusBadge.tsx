'use client';

import { Check, FlaskConical, Minus, SkipForward, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from './AppProviders';

export function ResultBadge({
  status,
  label,
}: {
  status: 'correct' | 'partial' | 'incorrect' | 'skipped';
  label?: string;
}) {
  const { t } = useI18n();

  if (status === 'correct') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-correct-border bg-correct-bg px-2.5 py-1 text-xs font-semibold text-correct">
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label ?? t.results.correct}</span>
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-partial-border bg-partial-bg px-2.5 py-1 text-xs font-semibold text-partial">
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label ?? t.results.partial}</span>
      </span>
    );
  }
  if (status === 'skipped') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-border-strong bg-subtle px-2.5 py-1 text-xs font-semibold text-ink-secondary">
        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label ?? t.results.skipped}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-incorrect-border bg-incorrect-bg px-2.5 py-1 text-xs font-semibold text-incorrect">
      <X className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label ?? t.results.incorrect}</span>
    </span>
  );
}

export function SourceModeBadge({
  generatedBy,
  model,
  className,
}: {
  generatedBy: 'gemini' | 'demo';
  model?: string;
  className?: string;
}) {
  const { t } = useI18n();

  if (generatedBy === 'demo') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-[5px] border border-partial-border bg-partial-bg px-2 py-0.5 font-mono text-[11px] font-medium text-partial',
          className
        )}
      >
        <FlaskConical className="h-3 w-3" aria-hidden="true" />
        <span>{t.common.demoMode}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[5px] border border-correct-border bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent-text',
        className
      )}
    >
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      <span>{model ? `Gemini (${model})` : t.common.geminiAi}</span>
    </span>
  );
}
