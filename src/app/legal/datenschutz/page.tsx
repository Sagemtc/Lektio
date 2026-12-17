'use client';

import { useEffect } from 'react';
import { useI18n } from '@/components/AppProviders';
import { LegalShell } from '@/components/legal/LegalShell';
import { PrivacyDataControls } from '@/components/PrivacyDataControls';
import { OPERATOR_INFO } from '@/lib/legal/operator';

export default function DatenschutzPage() {
  const { t } = useI18n();
  const d = t.legal.datenschutz;

  useEffect(() => {
    document.title = d.pageTitle;
  }, [d.pageTitle]);

  return (
    <LegalShell title={d.title} subtitle={d.subtitle}>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{d.s1Title}</h2>
        <p className="text-sm text-ink-secondary">{d.s1Intro}</p>
        <div className="rounded-[6px] border border-border-subtle bg-surface p-4 font-mono text-xs leading-relaxed text-ink">
          <p>{OPERATOR_INFO.fullName}</p>
          <p>{OPERATOR_INFO.address}</p>
          <p>E-Mail: {OPERATOR_INFO.email}</p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{d.s2Title}</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-secondary">
          {d.s2Items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
        <p className="font-mono text-xs text-ink-muted">
          Hosting: {OPERATOR_INFO.hostingProvider}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{d.s3Title}</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-secondary">
          {d.s3Items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{d.s4Title}</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-secondary">
          {d.s4Items.map((item, idx) => (
            <li key={idx}>
              {item}
              {idx === d.s4Items.length - 1 && (
                <span className="ml-1 font-mono">{OPERATOR_INFO.logRetention}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2 rounded-[8px] border border-border-subtle bg-surface p-5">
        <h2 className="text-lg font-semibold text-ink">{d.s5Title}</h2>
        <p className="text-sm text-ink-secondary">{d.s5P1}</p>
        <p className="text-sm text-ink-secondary">{d.s5P2}</p>
        <p className="text-sm text-ink-secondary">{d.s5P3}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{d.s6Title}</h2>
        <p className="text-sm text-ink-secondary">{d.s6Desc}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{d.s7Title}</h2>
        <p className="text-sm text-ink-secondary">{d.s7P1}</p>
        <p className="text-sm text-ink-secondary">{d.s7P2}</p>
        <div className="rounded-[6px] border border-border-subtle bg-surface p-4 text-sm text-ink-secondary">
          <p className="font-semibold text-ink">{d.dsbName}</p>
          <p>{d.dsbAddress}</p>
          <p>
            Tel: +43 1 52 152-0 · E-Mail:{' '}
            <span className="font-mono">dsb@dsb.gv.at</span> · Web:{' '}
            <a
              href="https://www.dsb.gv.at/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-text underline"
            >
              https://www.dsb.gv.at/
            </a>
          </p>
        </div>
      </section>

      <PrivacyDataControls />
    </LegalShell>
  );
}
