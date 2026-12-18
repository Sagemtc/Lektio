import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { useI18n } from '@/components/AppProviders';
import { SiteFooter } from '@/components/SiteFooter';
import {
  getAiAccountStatus,
  type DesktopAiAccountStatus,
} from '@/lib/tauri/commands';

export default function PrivacyPage() {
  const { t } = useI18n();
  const [aiConfig, setAiConfig] = useState<DesktopAiAccountStatus | null>(null);

  useEffect(() => {
    document.title = t.privacy.pageTitle;
  }, [t.privacy.pageTitle]);

  useEffect(() => {
    getAiAccountStatus()
      .then((d) => setAiConfig(d))
      .catch(() => setAiConfig(null));
  }, []);

  const sections = [
    { title: t.privacy.s1Title, body: t.privacy.s1Body },
    { title: t.privacy.s2Title, body: t.privacy.s2Body },
    { title: t.privacy.s3Title, body: t.privacy.s3Body },
    { title: t.privacy.s4Title, body: t.privacy.s4Body },
    { title: t.privacy.s5Title, body: t.privacy.s5Body },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <AppHeader
        aiConfig={aiConfig}
        onAccountChange={(next) => setAiConfig(next)}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.privacy.backToDashboard}</span>
        </Link>

        <article className="mt-5 rounded-[8px] border border-border-subtle bg-surface p-6 sm:p-8">
          <p className="font-mono text-xs uppercase tracking-wider text-accent-text">
            {t.privacy.eyebrow}
          </p>
          <h1 className="mt-1.5 flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            <ShieldCheck className="h-6 w-6 shrink-0 text-accent-text" aria-hidden="true" />
            <span>{t.privacy.title}</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            {t.privacy.subtitle}
          </p>

          <div className="mt-7 space-y-6 border-t border-border-subtle pt-6">
            {sections.map((sec) => (
              <section key={sec.title} className="space-y-1.5">
                <h2 className="text-base font-semibold text-ink">
                  {sec.title}
                </h2>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  {sec.body}
                </p>
              </section>
            ))}
          </div>

          <div className="mt-8 border-t border-border-subtle pt-5">
            <Link
              to="/settings"
              className="inline-flex min-h-10 items-center rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover"
            >
              {t.privacy.goToSettings}
            </Link>
          </div>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
