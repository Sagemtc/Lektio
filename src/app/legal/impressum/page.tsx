'use client';

import { useEffect } from 'react';
import { useI18n } from '@/components/AppProviders';
import { LegalShell } from '@/components/legal/LegalShell';
import { OPERATOR_INFO } from '@/lib/legal/operator';

export default function ImpressumPage() {
  const { t } = useI18n();

  useEffect(() => {
    document.title = t.legal.impressum.pageTitle;
  }, [t.legal.impressum.pageTitle]);

  return (
    <LegalShell
      title={t.legal.impressum.title}
      subtitle={t.legal.impressum.subtitle}
    >
      <section className="rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-ink">
          {t.legal.impressum.operatorHeading}
        </h2>
        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium text-ink-secondary">
              {t.legal.impressum.labelName}
            </dt>
            <dd className="font-mono text-ink">{OPERATOR_INFO.fullName}</dd>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium text-ink-secondary">
              {t.legal.impressum.labelAddress}
            </dt>
            <dd className="font-mono text-ink">{OPERATOR_INFO.address}</dd>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium text-ink-secondary">
              {t.legal.impressum.labelEmail}
            </dt>
            <dd className="font-mono text-ink">{OPERATOR_INFO.email}</dd>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium text-ink-secondary">
              {t.legal.impressum.labelPhone}
            </dt>
            <dd className="font-mono text-ink">{OPERATOR_INFO.phone}</dd>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium text-ink-secondary">
              {t.legal.impressum.labelBusiness}
            </dt>
            <dd className="font-mono text-xs leading-relaxed text-ink-secondary">
              {OPERATOR_INFO.businessDetails}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">
          {t.legal.impressum.classificationHeading}
        </h2>
        <p className="text-sm text-ink-secondary">
          {t.legal.impressum.medienG}
        </p>
        <p className="text-sm text-ink-secondary">{t.legal.impressum.ecg}</p>
      </section>

      <section className="rounded-[8px] border border-border-subtle bg-subtle p-5">
        <h2 className="text-base font-semibold text-ink">
          {t.legal.impressum.checklistHeading}
        </h2>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-ink-secondary">
          {t.legal.impressum.checklistItems.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>
    </LegalShell>
  );
}
