'use client';

import { useEffect } from 'react';
import { useI18n } from '@/components/AppProviders';
import { LegalShell } from '@/components/legal/LegalShell';

export default function NutzungsbedingungenPage() {
  const { t } = useI18n();
  const n = t.legal.nutzungsbedingungen;

  useEffect(() => {
    document.title = n.pageTitle;
  }, [n.pageTitle]);

  return (
    <LegalShell title={n.title} subtitle={n.subtitle}>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{n.s1Title}</h2>
        <p className="text-sm text-ink-secondary">{n.s1Desc}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{n.s2Title}</h2>
        <p className="text-sm text-ink-secondary">{n.s2Intro}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-secondary">
          {n.s2Items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{n.s3Title}</h2>
        <p className="text-sm text-ink-secondary">{n.s3Desc}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{n.s4Title}</h2>
        <p className="text-sm text-ink-secondary">{n.s4Desc}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{n.s5Title}</h2>
        <p className="text-sm text-ink-secondary">{n.s5Desc}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{n.s6Title}</h2>
        <p className="text-sm text-ink-secondary">{n.s6Desc}</p>
      </section>
    </LegalShell>
  );
}
