import { Download, Loader2, X } from 'lucide-react';
import { useAppUpdater, useI18n } from '@/components/AppProviders';
import { interpolate } from '@/lib/i18n';

export function UpdateBanner() {
  const { t } = useI18n();
  const { status, updateInfo, error, dismissed, installNow, dismiss } =
    useAppUpdater();

  if (
    dismissed ||
    !updateInfo?.updateAvailable ||
    (status !== 'available' && status !== 'installing')
  ) {
    return null;
  }

  const isInstalling = status === 'installing';
  const desc = updateInfo.willRestart
    ? t.updater.availableDescRestart
    : interpolate(t.updater.availableDescDownload, {
        version: updateInfo.latestVersion,
      });

  return (
    <div
      role="status"
      className="shrink-0 border-b border-accent-border/40 bg-accent-soft px-4 py-2 text-xs text-ink"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Download
            className="h-3.5 w-3.5 shrink-0 text-accent-text"
            aria-hidden="true"
          />
          <span className="font-semibold text-accent-text">
            {interpolate(t.updater.availableTitle, {
              version: updateInfo.latestVersion,
            })}
          </span>
          <span className="hidden text-ink-secondary sm:inline">{desc}</span>
          {error && <span className="text-incorrect">{error}</span>}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={isInstalling}
            onClick={() => void installNow()}
            className="inline-flex min-h-7 items-center gap-1.5 rounded-[5px] bg-accent-solid px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-solid-hover disabled:opacity-60"
          >
            {isInstalling ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                <span>{t.updater.installing}</span>
              </>
            ) : (
              <span>
                {updateInfo.canAutoInstall
                  ? t.updater.installRestart
                  : t.updater.downloadUpdate}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={dismiss}
            disabled={isInstalling}
            aria-label={t.updater.dismissAria}
            className="flex h-7 w-7 items-center justify-center rounded-[5px] text-ink-secondary transition-colors hover:bg-subtle hover:text-ink disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
