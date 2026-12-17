'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { useI18n } from './AppProviders';
import { FeedbackDialog } from './FeedbackDialog';
import { CookieSettingsDialog } from './legal/CookieSettingsDialog';

export function SiteFooter() {
  const { t } = useI18n();
  const [cookieDialogOpen, setCookieDialogOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <>
      <footer className="mt-16 border-t border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col justify-between gap-4 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:px-6">
          <p className="font-mono">{t.footer.tagline}</p>

          <nav
            aria-label={t.footer.navAria}
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-accent-text hover:underline"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.feedback.triggerFooter}</span>
            </button>
            <Link
              href="/legal/impressum"
              className="text-ink-secondary hover:text-ink hover:underline"
            >
              {t.footer.impressum}
            </Link>
            <Link
              href="/legal/datenschutz"
              className="text-ink-secondary hover:text-ink hover:underline"
            >
              {t.footer.privacy}
            </Link>
            <Link
              href="/legal/nutzungsbedingungen"
              className="text-ink-secondary hover:text-ink hover:underline"
            >
              {t.footer.terms}
            </Link>
            <button
              type="button"
              onClick={() => setCookieDialogOpen(true)}
              className="cursor-pointer text-ink-secondary hover:text-ink hover:underline"
            >
              {t.footer.cookies}
            </button>
            <Link
              href="/legal/kontakt"
              className="text-ink-secondary hover:text-ink hover:underline"
            >
              {t.footer.contact}
            </Link>
          </nav>
        </div>
      </footer>

      <CookieSettingsDialog
        open={cookieDialogOpen}
        onClose={() => setCookieDialogOpen(false)}
      />

      <FeedbackDialog
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        initialCategory="improvement"
      />
    </>
  );
}
