import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Info,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { interpolate } from '@/lib/i18n';
import {
  analyzeImportConflicts,
  MAX_BACKUP_BYTES,
  parseBackupJson,
  type ImportConflictAnalysis,
  type ImportConflictStrategy,
  type ValidatedBackup,
} from '@/lib/storage/backup';
import { storageRepo } from '@/lib/storage/tauri-sqlite';
import {
  dbExportBackupWithDialog,
  disconnectGeminiKey,
  isTauriRuntime,
} from '@/lib/tauri/commands';
import { useI18n, useSessionDraft } from './AppProviders';

interface PendingImport {
  filename: string;
  payload: ValidatedBackup;
  analysis: ImportConflictAnalysis;
}

interface PrivacyDataControlsProps {
  onDataCleared?: () => void;
}

export function PrivacyDataControls({
  onDataCleared,
}: PrivacyDataControlsProps) {
  const { t } = useI18n();
  const { resetDraft } = useSessionDraft();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [strategy, setStrategy] = useState<ImportConflictStrategy>('skip');

  const handleExport = async () => {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const defaultName = `lektio-datenexport-${new Date().toISOString().slice(0, 10)}.json`;

      if (isTauriRuntime()) {
        const summary = await dbExportBackupWithDialog(defaultName);
        if (!summary) {
          return;
        }
        setStatusMsg(
          interpolate(t.privacyControls.exportSuccess, {
            collections: summary.collections,
            quizzes: summary.quizzes,
          })
        );
        return;
      }

      const payload = await storageRepo.exportAllData();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultName;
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
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to export backup.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMsg(null);
    setErrorMsg(null);
    setPendingImport(null);

    if (file.size > MAX_BACKUP_BYTES) {
      setErrorMsg(t.privacyControls.importErrorTooLarge);
      return;
    }

    setBusy(true);
    try {
      const rawText = await file.text();
      const parsed = parseBackupJson(rawText);
      if (!parsed.ok) {
        if (parsed.reason === 'invalid_json') {
          setErrorMsg(t.privacyControls.importErrorInvalidJson);
        } else if (parsed.reason === 'unsupported_version') {
          setErrorMsg(t.privacyControls.importErrorUnsupportedVersion);
        } else {
          setErrorMsg(t.privacyControls.importErrorInvalidSchema);
        }
        return;
      }

      const [existingCols, existingQuizzes, existingCards] = await Promise.all([
        storageRepo.listCollections(),
        storageRepo.listQuizzes(),
        storageRepo.listReviewCards(),
      ]);
      const guideColIds = new Set<string>();
      await Promise.all(
        existingCols.map(async (c) => {
          const g = await storageRepo.getStudyGuideByCollection(c.id);
          if (g) guideColIds.add(c.id);
        })
      );
      const analysis = analyzeImportConflicts(
        parsed.data,
        new Set(existingCols.map((c) => c.id)),
        new Set(existingQuizzes.map((q) => q.id)),
        new Set(existingCards.map((c) => c.id)),
        guideColIds
      );

      setStrategy('skip');
      setPendingImport({
        filename: file.name,
        payload: parsed.data,
        analysis,
      });
    } catch {
      setErrorMsg(t.privacyControls.importErrorInvalidJson);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const summary = await storageRepo.importData(
        pendingImport.payload,
        strategy
      );
      setPendingImport(null);
      setStatusMsg(
        interpolate(t.privacyControls.importSuccess, {
          addedCols: summary.collectionsAdded,
          addedQuizzes: summary.quizzesAdded,
          replaced: summary.collectionsReplaced + summary.quizzesReplaced,
          skipped: summary.collectionsSkipped + summary.quizzesSkipped,
        })
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t.privacyControls.importErrorInvalidSchema
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    setPendingImport(null);
    try {
      await storageRepo.clearAllData();
      try {
        for (const key of [
          'lektio_theme',
          'lektio_accent',
          'lektio_locale',
          'lektio_quiz_language',
          'lektio_onboarding_completed',
          'lektio_auto_update',
          'lektio:browser-db:v1',
        ]) {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage access errors
      }
      resetDraft();
      let keyringError: string | null = null;
      try {
        await disconnectGeminiKey();
      } catch (err) {
        keyringError =
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Keyring access failed.';
      }
      if (keyringError) {
        setErrorMsg(
          interpolate(t.privacyControls.deleteKeyringWarning, {
            error: keyringError,
          })
        );
      } else {
        setStatusMsg(t.privacyControls.deleteSuccess);
      }
      onDataCleared?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not delete local data.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="gdpr-self-service-heading"
      className="mt-6 rounded-[8px] border border-border-subtle bg-surface p-5 sm:p-6"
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

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileSelected}
          className="visually-hidden"
          aria-label={t.privacyControls.importButton}
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-10 items-center gap-2 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>{t.privacyControls.importButton}</span>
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

      {pendingImport && (
        <div className="mt-4 space-y-3 rounded-[7px] border border-border-strong bg-canvas p-4 text-sm">
          <div>
            <p className="font-semibold text-ink">
              {interpolate(t.privacyControls.importPreviewTitle, {
                filename: pendingImport.filename,
              })}
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {interpolate(t.privacyControls.importPreviewCounts, {
                collections: pendingImport.analysis.totalCollections,
                quizzes: pendingImport.analysis.totalQuizzes,
              })}
              {(pendingImport.analysis.totalReviewCards > 0 ||
                pendingImport.analysis.totalStudyGuides > 0) &&
                ` · ${pendingImport.analysis.totalReviewCards} card(s) · ${pendingImport.analysis.totalStudyGuides} guide(s)`}
            </p>
          </div>

          {pendingImport.analysis.hasConflicts && (
            <div className="space-y-2.5 border-t border-border-subtle pt-3">
              <p className="text-xs font-medium text-partial">
                {interpolate(t.privacyControls.importConflictWarning, {
                  collections: pendingImport.analysis.conflictingCollections,
                  quizzes: pendingImport.analysis.conflictingQuizzes,
                })}
              </p>
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-medium text-ink">
                  {t.privacyControls.importStrategyLabel}
                </legend>
                {(
                  [
                    ['skip', t.privacyControls.importStrategySkip],
                    ['copy', t.privacyControls.importStrategyCopy],
                    ['replace', t.privacyControls.importStrategyReplace],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary"
                  >
                    <input
                      type="radio"
                      name="import-conflict-strategy"
                      value={value}
                      checked={strategy === value}
                      onChange={() => setStrategy(value)}
                      className="h-4 w-4 accent-accent-solid"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </fieldset>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmImport}
              className="min-h-10 rounded-[6px] bg-accent-solid px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-50"
            >
              {t.privacyControls.importConfirmButton}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPendingImport(null)}
              className="min-h-10 rounded-[6px] border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50"
            >
              {t.privacyControls.cancelButton}
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[6px] border border-incorrect-border bg-incorrect-bg p-3 text-xs text-incorrect"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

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
