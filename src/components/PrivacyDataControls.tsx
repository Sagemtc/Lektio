'use client';

import { useState } from 'react';
import { Check, Download, Info, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { interpolate } from '@/lib/i18n';
import { clearConsentPreferences } from '@/lib/legal/consent';
import { storageRepo } from '@/lib/storage/indexeddb';
import { useI18n } from './AppProviders';

export function PrivacyDataControls() {
  const { t } = useI18n();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const payload = await storageRepo.exportAllData();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lektio-datenexport-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(
        interpolate(t.privacyControls.exportSuccess, {
          collections: payload.collections.length,
          quizzes: payload.quizzes.length,
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setStatusMsg(null);
    try {
      await storageRepo.clearAllData();
      clearConsentPreferences();
      await fetch('/api/auth/ai-account', { method: 'DELETE' }).catch(
        () => undefined
      );
      setStatusMsg(t.privacyControls.deleteSuccess);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="gdpr-self-service-heading"
      className="mt-6 rounded-[8px] border border-border-subtle bg-surface p-5"
    >
      <h2
        id="gdpr-self-service-heading"
        className="text-base font-semibold text-ink"
      >
        {t.privacyControls.heading}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
        {t.privacyControls.desc}
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleExport}
          className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-accent-border bg-accent-soft px-4 py-2 text-sm font-medium text-accent-text transition-colors hover:bg-accent-soft-hover disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{t.privacyControls.exportButton}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirmOpen(true)}
          className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg px-4 py-2 text-sm font-medium text-incorrect transition-colors hover:opacity-90 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>{t.privacyControls.deleteAllButton}</span>
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-[6px] border border-correct-border bg-correct-bg p-3 text-xs text-correct"
        >
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 rounded-[6px] bg-canvas p-3 text-xs leading-relaxed text-ink-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <span>
          <strong>{t.privacyControls.importantTitle}</strong>{' '}
          {t.privacyControls.importantDesc}
        </span>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={t.privacyControls.confirmTitle}
        description={t.privacyControls.confirmDesc}
        confirmLabel={t.privacyControls.confirmButton}
        cancelLabel={t.privacyControls.cancelButton}
        onConfirm={handleDeleteAll}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
}
