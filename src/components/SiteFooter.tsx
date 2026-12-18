import { Link } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { GITHUB_ISSUES_URL, openExternalUrl } from '@/lib/tauri/commands';
import { useI18n } from './AppProviders';

export function SiteFooter() {
  const { t } = useI18n();

  return (
    <footer className="mt-16 border-t border-border-subtle bg-surface">
      <div className="mx-auto flex max-w-5xl flex-col justify-between gap-4 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:px-6">
        <p className="font-mono">{t.footer.tagline}</p>

        <nav
          aria-label={t.footer.navAria}
          className="flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          <button
            type="button"
            onClick={() => void openExternalUrl(GITHUB_ISSUES_URL)}
            className="inline-flex cursor-pointer items-center gap-1 font-medium text-accent-text hover:underline"
          >
            <span>{t.feedback.triggerFooter}</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>
          <Link
            to="/privacy"
            className="text-ink-secondary hover:text-ink hover:underline"
          >
            {t.footer.privacy}
          </Link>
          <Link
            to="/settings"
            className="text-ink-secondary hover:text-ink hover:underline"
          >
            {t.footer.settings}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
