'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Shield, X } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { interpolate } from '@/lib/i18n';
import {
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  getConsentPreferences,
  saveConsentPreferences,
  subscribeConsent,
  type ConsentPreferences,
} from '@/lib/legal/consent';

interface CookieSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (prefs: ConsentPreferences) => void;
}

export function CookieSettingsDialog({
  open,
  onClose,
  onSaved,
}: CookieSettingsDialogProps) {
  const { locale, t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const storedRaw = useSyncExternalStore(
    subscribeConsent,
    () => window.localStorage.getItem(CONSENT_STORAGE_KEY),
    () => null
  );
  const savedPrefs: ConsentPreferences = storedRaw
    ? getConsentPreferences()
    : {
        version: CONSENT_VERSION,
        updatedAt: null,
        necessary: true,
        analytics: false,
        marketing: false,
      };
  const [draftAnalytics, setDraftAnalytics] = useState<boolean | null>(null);
  const [draftMarketing, setDraftMarketing] = useState<boolean | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const analytics = draftAnalytics ?? savedPrefs.analytics;
  const marketing = draftMarketing ?? savedPrefs.marketing;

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
    setDraftAnalytics(null);
    setDraftMarketing(null);
    setJustSaved(false);
    onClose();
  };

  const commit = (nextAnalytics: boolean, nextMarketing: boolean) => {
    const updated = saveConsentPreferences({
      analytics: nextAnalytics,
      marketing: nextMarketing,
    });
    setDraftAnalytics(null);
    setDraftMarketing(null);
    setJustSaved(true);
    onSaved?.(updated);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cookie-settings-title"
      onClose={handleClose}
      className="max-w-[min(34rem,calc(100vw-2rem))]"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-start gap-2.5">
            <Shield
              className="mt-0.5 h-5 w-5 shrink-0 text-accent-text"
              aria-hidden="true"
            />
            <div>
              <h1
                id="cookie-settings-title"
                className="text-lg font-semibold text-ink"
              >
                {t.cookieDialog.title}
              </h1>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {t.cookieDialog.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t.cookieDialog.closeAria}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-ink-secondary hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm">
          <p className="text-xs leading-relaxed text-ink-secondary">
            {t.cookieDialog.intro}
          </p>

          <div className="rounded-[7px] border border-border-subtle bg-canvas p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                {t.cookieDialog.necessaryTitle}
              </span>
              <span className="rounded-[4px] bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent-text">
                {t.cookieDialog.alwaysActive}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {t.cookieDialog.necessaryDesc}
            </p>
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[7px] border border-border-subtle bg-surface p-3.5">
            <div>
              <span className="block font-semibold text-ink">
                {t.cookieDialog.analyticsTitle}
              </span>
              <span className="mt-0.5 block text-xs text-ink-secondary">
                {t.cookieDialog.analyticsDesc}
              </span>
            </div>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setDraftAnalytics(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-accent-solid"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[7px] border border-border-subtle bg-surface p-3.5">
            <div>
              <span className="block font-semibold text-ink">
                {t.cookieDialog.marketingTitle}
              </span>
              <span className="mt-0.5 block text-xs text-ink-secondary">
                {t.cookieDialog.marketingDesc}
              </span>
            </div>
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setDraftMarketing(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-accent-solid"
            />
          </label>

          {savedPrefs.updatedAt && (
            <p className="font-mono text-[11px] text-ink-muted">
              {interpolate(t.cookieDialog.savedState, {
                version: savedPrefs.version,
                date: new Date(savedPrefs.updatedAt).toLocaleString(
                  locale === 'de' ? 'de-AT' : 'en-GB'
                ),
              })}
            </p>
          )}

          {justSaved && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-[6px] border border-correct-border bg-correct-bg p-2.5 text-xs text-correct"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.cookieDialog.savedNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4">
            <Link
              href="/legal/cookies"
              onClick={() => dialogRef.current?.close()}
              className="text-xs font-medium text-accent-text hover:underline"
            >
              {t.cookieDialog.detailsLink}
            </Link>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => commit(false, false)}
                className="min-h-10 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
              >
                {t.cookieDialog.rejectAll}
              </button>
              <button
                type="button"
                onClick={() => commit(analytics, marketing)}
                className="min-h-10 rounded-[6px] border border-accent-border bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent-text hover:bg-accent-soft-hover"
              >
                {t.cookieDialog.saveSelection}
              </button>
              <button
                type="button"
                onClick={() => commit(true, true)}
                className="min-h-10 rounded-[6px] bg-accent-solid px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-solid-hover"
              >
                {t.cookieDialog.acceptAll}
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
