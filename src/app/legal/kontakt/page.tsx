'use client';

import { useEffect } from 'react';
import { useI18n } from '@/components/AppProviders';
import { LegalShell } from '@/components/legal/LegalShell';
import { PrivacyDataControls } from '@/components/PrivacyDataControls';
import { OPERATOR_INFO } from '@/lib/legal/operator';

export default function KontaktPage() {
  const { t } = useI18n();
  const k = t.legal.kontakt;

  useEffect(() => {
    document.title = k.pageTitle;
  }, [k.pageTitle]);

  return (
    <LegalShell title={k.title} subtitle={k.subtitle}>
      <section className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-ink">
          {k.operatorHeading}
        </h2>
        <div className="mt-3 space-y-1.5 font-mono text-xs leading-relaxed text-ink">
          <p>{OPERATOR_INFO.fullName}</p>
          <p>{OPERATOR_INFO.address}</p>
          <p>
            {t.legal.impressum.labelEmail} {OPERATOR_INFO.email}
          </p>
          <p>
            {t.legal.impressum.labelPhone} {OPERATOR_INFO.phone}
          </p>
        </div>
        <p className="mt-4 text-sm text-ink-secondary">{k.gdprNote}</p>
      </section>

      <PrivacyDataControls />
    </LegalShell>
  );
}
