'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { AiAccountConfig } from '@/components/AiAccountDialog';
import { AppHeader } from '@/components/AppHeader';
import { useI18n } from '@/components/AppProviders';
import { SiteFooter } from '@/components/SiteFooter';
import { hasOperatorPlaceholders } from '@/lib/legal/operator';
import { cn } from '@/lib/utils';

export function LegalShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [aiConfig, setAiConfig] = useState<AiAccountConfig | null>(null);
  const showOperatorNotice = hasOperatorPlaceholders();

  const LEGAL_NAV = [
    { href: '/legal/impressum', label: t.legal.tabs.impressum },
    { href: '/legal/datenschutz', label: t.legal.tabs.datenschutz },
    { href: '/legal/nutzungsbedingungen', label: t.legal.tabs.nutzungsbedingungen },
    { href: '/legal/cookies', label: t.legal.tabs.cookies },
    { href: '/legal/kontakt', label: t.legal.tabs.kontakt },
  ];

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then((d) => setAiConfig(d))
      .catch(() => setAiConfig(null));
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <AppHeader
        aiConfig={aiConfig}
        onAccountChange={(next) => setAiConfig(next)}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <nav
          aria-label={t.legal.navAria}
          className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-4"
        >
          {LEGAL_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-accent-solid text-white'
                    : 'border border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <header className="mt-6 border-b border-border-subtle pb-5">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            {t.legal.eyebrow}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">{subtitle}</p>
        </header>

        {t.legal.authoritativeNote && (
          <p className="mt-4 rounded-[6px] border border-border-subtle bg-surface px-3.5 py-2 text-xs text-ink-secondary">
            {t.legal.authoritativeNote}
          </p>
        )}

        {showOperatorNotice && (
          <div className="mt-4 rounded-[7px] border border-partial-border bg-partial-bg p-4 text-xs leading-relaxed text-ink-secondary">
            <p className="font-semibold text-partial">
              {t.legal.operatorBannerTitle}
            </p>
            <p className="mt-1">{t.legal.operatorBannerDesc}</p>
          </div>
        )}

        <article className="mt-6 max-w-[72ch] space-y-6 text-[0.95rem] leading-relaxed text-ink">
          {children}
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
