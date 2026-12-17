'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { Shield } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import {
  CONSENT_STORAGE_KEY,
  dismissStorageNotice,
  subscribeConsent,
} from '@/lib/legal/consent';

export function FirstVisitCookieBanner() {
  const { t } = useI18n();

  const consentState = useSyncExternalStore(
    subscribeConsent,
    () => window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? 'UNSET',
    () => 'SSR'
  );

  if (consentState !== 'UNSET') {
    return null;
  }

  return (
    <aside
      aria-label={t.cookieBanner.title}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-xl rounded-[8px] border border-border-strong bg-surface px-4 py-3 shadow-lg sm:inset-x-6 sm:bottom-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <Shield
            className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
            aria-hidden="true"
          />
          <p className="text-xs leading-relaxed text-ink-secondary">
            {t.cookieBanner.body}{' '}
            <Link
              href="/legal/cookies"
              className="font-medium text-accent-text underline"
            >
              {t.cookieBanner.cookiesLink}
            </Link>
          </p>
        </div>

        <button
          type="button"
          onClick={() => dismissStorageNotice()}
          className="min-h-9 shrink-0 self-end rounded-[6px] bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover sm:self-center"
        >
          {t.cookieBanner.dismiss}
        </button>
      </div>
    </aside>
  );
}
