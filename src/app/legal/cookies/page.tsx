'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/components/AppProviders';
import { CookieSettingsDialog } from '@/components/legal/CookieSettingsDialog';
import { LegalShell } from '@/components/legal/LegalShell';

export default function CookiesPage() {
  const { t } = useI18n();
  const c = t.legal.cookies;
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    document.title = c.pageTitle;
  }, [c.pageTitle]);

  return (
    <LegalShell title={c.title} subtitle={c.subtitle}>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">{c.s1Title}</h2>
        <p className="text-sm text-ink-secondary">{c.s1P1}</p>
        <p className="text-sm text-ink-secondary">{c.s1P2}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">{c.s2Title}</h2>

        <div className="overflow-x-auto rounded-[8px] border border-border-subtle bg-surface">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="visually-hidden">{c.s2Title}</caption>
            <thead>
              <tr className="border-b border-border-subtle bg-subtle text-ink">
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {c.colName}
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {c.colCategory}
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {c.colPurpose}
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {c.colDuration}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-ink-secondary">
              {c.rows.map((row) => (
                <tr key={row.name}>
                  <td className="px-3.5 py-2.5 font-mono text-ink">
                    {row.name}
                  </td>
                  <td className="px-3.5 py-2.5">{row.category}</td>
                  <td className="px-3.5 py-2.5">{row.purpose}</td>
                  <td className="px-3.5 py-2.5 font-mono">{row.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="min-h-11 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover"
        >
          {c.openButton}
        </button>
      </div>

      <CookieSettingsDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />
    </LegalShell>
  );
}
