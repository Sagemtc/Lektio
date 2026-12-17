'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { Shield } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import {
  CONSENT_STORAGE_KEY,
  saveConsentPreferences,
  subscribeConsent,
} from '@/lib/legal/consent';
import { CookieSettingsDialog } from './CookieSettingsDialog';

export function FirstVisitCookieBanner() {
  const { t } = useI18n();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const consentState = useSyncExternalStore(
    subscribeConsent,
    () => window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? 'UNSET',
    () => 'SSR'
  );

  if (consentState !== 'UNSET' && !customizeOpen) {
    return null;
  }

  return (
    <>
      {consentState === 'UNSET' && (
        <aside
          aria-labelledby="first-visit-cookie-title"
          className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-3xl rounded-[8px] border border-border-strong bg-surface p-4 shadow-lg sm:inset-x-6 sm:bottom-5 sm:p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Shield
                className="mt-0.5 h-5 w-5 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <div>
                <h2
                  id="first-visit-cookie-title"
                  className="text-sm font-semibold text-ink"
                >
                  {t.cookieBanner.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {t.cookieBanner.body}{' '}
                  <Link
                    href="/legal/cookies"
                    className="font-medium text-accent-text underline"
                  >
                    {t.cookieBanner.cookiesLink}
                  </Link>
                  {' — '}
                  <Link
                    href="/legal/datenschutz"
                    className="font-medium text-accent-text underline"
                  >
                    {t.cookieBanner.privacyLink}
                  </Link>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                className="min-h-10 rounded-[6px] border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
              >
                {t.cookieBanner.customize}
              </button>
              <button
                type="button"
                onClick={() =>
                  saveConsentPreferences({ analytics: false, marketing: false })
                }
                className="min-h-10 rounded-[6px] border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle"
              >
                {t.cookieDialog.rejectAll}
              </button>
              <button
                type="button"
                onClick={() =>
                  saveConsentPreferences({ analytics: true, marketing: true })
                }
                className="min-h-10 rounded-[6px] bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover"
              >
                {t.cookieDialog.acceptAll}
              </button>
            </div>
          </div>
        </aside>
      )}

      <CookieSettingsDialog
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        onSaved={() => setCustomizeOpen(false)}
      />
    </>
  );
}
