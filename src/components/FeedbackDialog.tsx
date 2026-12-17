'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Mail,
  MessageSquarePlus,
  X,
} from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { OPERATOR_INFO } from '@/lib/legal/operator';
import type { FeedbackCategory, FeedbackContext } from '@/lib/schemas/api';
import { cn } from '@/lib/utils';

interface FeedbackDialogProps {
  open: boolean;
  onClose: () => void;
  initialCategory?: FeedbackCategory;
  questionContext?: FeedbackContext;
}

export function FeedbackDialog({
  open,
  onClose,
  initialCategory = 'improvement',
  questionContext,
}: FeedbackDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [categoryOverride, setCategoryOverride] =
    useState<FeedbackCategory | null>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const category = categoryOverride ?? initialCategory;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    setCategoryOverride(null);
    setMessage('');
    setError(null);
    setSubmitted(false);
    setSubmitting(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5 || submitting) return;

    setError(null);
    setSubmitting(true);
    try {
      const pagePath =
        typeof window !== 'undefined' ? window.location.pathname : undefined;
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          message: message.trim(),
          context: {
            page: pagePath,
            ...questionContext,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t.feedback.submitError);
        return;
      }
      setSubmitted(true);
      setMessage('');
    } catch {
      setError(t.feedback.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  const hasOperatorEmail =
    OPERATOR_INFO.email.includes('@') && !OPERATOR_INFO.email.includes('[');

  const categories: Array<{ value: FeedbackCategory; label: string }> = [
    { value: 'confusing_question', label: t.feedback.catQuestion },
    { value: 'improvement', label: t.feedback.catImprovement },
    { value: 'bug', label: t.feedback.catBug },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="feedback-dialog-title"
      onClose={handleClose}
      className="max-w-[min(32rem,calc(100vw-2rem))]"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-start gap-2.5">
            <MessageSquarePlus
              className="mt-0.5 h-5 w-5 shrink-0 text-accent-text"
              aria-hidden="true"
            />
            <div>
              <h2
                id="feedback-dialog-title"
                className="text-lg font-semibold text-ink"
              >
                {t.feedback.dialogTitle}
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {t.feedback.dialogSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t.feedback.closeAria}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4">
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[7px] border border-correct-border bg-correct-bg p-4 text-sm text-correct"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">{t.feedback.successTitle}</p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {t.feedback.successBody}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-10 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <span className="block text-xs font-medium text-ink">
                {t.feedback.categoryLabel}
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {categories.map((item) => {
                  const active = category === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategoryOverride(item.value)}
                      className={cn(
                        'min-h-9 rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-accent-border bg-accent-soft text-accent-text'
                          : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {questionContext?.questionText && (
              <div className="rounded-[6px] border border-border-subtle bg-canvas p-3 text-xs">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  {t.feedback.contextHeading}
                </p>
                <p className="mt-1 font-medium text-ink">
                  {questionContext.questionText}
                </p>
                {questionContext.sourceLabel && (
                  <p className="mt-1 font-mono text-[11px] text-ink-muted">
                    {questionContext.sourceLabel}
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="feedback-message"
                className="block text-xs font-medium text-ink"
              >
                {t.feedback.messageLabel}
              </label>
              <textarea
                id="feedback-message"
                rows={4}
                required
                minLength={5}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t.feedback.messagePlaceholder}
                className="mt-1.5 w-full rounded-[6px] border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
              />
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                {t.feedback.privacyHint}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3 text-xs text-incorrect"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
              {hasOperatorEmail ? (
                <a
                  href={`mailto:${OPERATOR_INFO.email}?subject=${encodeURIComponent(
                    'Lektio Feedback'
                  )}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-text hover:underline"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.feedback.emailFallback}</span>
                </a>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="min-h-10 rounded-[6px] border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting || message.trim().length < 5}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-accent-solid px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>{t.feedback.sending}</span>
                    </>
                  ) : (
                    <span>{t.feedback.submit}</span>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
