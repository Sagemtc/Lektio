import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { BookOpen, Copy, Minus, Square, X } from 'lucide-react';
import { useI18n } from '@/components/AppProviders';
import { isTauriRuntime } from '@/lib/tauri/commands';

type ResizeDirection =
  | 'East'
  | 'North'
  | 'NorthEast'
  | 'NorthWest'
  | 'South'
  | 'SouthEast'
  | 'SouthWest'
  | 'West';

// eslint-disable-next-line react-refresh/only-export-components
export function useWindowMaximized(): boolean {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const win = getCurrentWindow();
    let mounted = true;
    let unlisten: (() => void) | undefined;

    const sync = () => {
      void win
        .isMaximized()
        .then((val) => {
          if (mounted) setIsMaximized(val);
        })
        .catch(() => undefined);
    };

    sync();
    void win
      .onResized(() => sync())
      .then((fn) => {
        if (mounted) unlisten = fn;
        else fn();
      })
      .catch(() => undefined);

    return () => {
      mounted = false;
      unlisten?.();
    };
  }, []);

  return isMaximized;
}

export function WindowResizeHandles({ isMaximized }: { isMaximized: boolean }) {
  if (!isTauriRuntime() || isMaximized) return null;

  const startResize =
    (direction: ResizeDirection) => (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      void getCurrentWindow()
        .startResizeDragging(direction)
        .catch(() => undefined);
    };

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50">
      <div
        onMouseDown={startResize('North')}
        className="pointer-events-auto absolute top-0 left-2 right-32 h-[3px] cursor-ns-resize"
      />
      <div
        onMouseDown={startResize('South')}
        className="pointer-events-auto absolute bottom-0 left-2 right-2 h-1 cursor-ns-resize"
      />
      <div
        onMouseDown={startResize('West')}
        className="pointer-events-auto absolute left-0 top-2 bottom-2 w-1 cursor-ew-resize"
      />
      <div
        onMouseDown={startResize('East')}
        className="pointer-events-auto absolute right-0 top-9 bottom-2 w-1 cursor-ew-resize"
      />
      <div
        onMouseDown={startResize('NorthWest')}
        className="pointer-events-auto absolute left-0 top-0 h-2.5 w-2.5 cursor-nwse-resize"
      />
      <div
        onMouseDown={startResize('SouthWest')}
        className="pointer-events-auto absolute left-0 bottom-0 h-2.5 w-2.5 cursor-nesw-resize"
      />
      <div
        onMouseDown={startResize('SouthEast')}
        className="pointer-events-auto absolute right-0 bottom-0 h-2.5 w-2.5 cursor-nwse-resize"
      />
    </div>
  );
}

export function WindowTitleBar({ isMaximized }: { isMaximized: boolean }) {
  const { t } = useI18n();

  if (!isTauriRuntime()) return null;

  const win = getCurrentWindow();

  const handleDragMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (e.detail === 2) {
      void win.toggleMaximize().catch(() => undefined);
      return;
    }
    void win.startDragging().catch(() => undefined);
  };

  return (
    <div className="flex h-9 shrink-0 select-none items-center justify-between border-b border-border-subtle bg-surface">
      <div
        data-tauri-drag-region
        onMouseDown={handleDragMouseDown}
        className="flex h-full min-w-0 flex-1 items-center gap-2 px-3"
      >
        <span className="pointer-events-none flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-accent-solid text-white">
          <BookOpen className="h-3 w-3" aria-hidden="true" />
        </span>
        <span className="pointer-events-none truncate font-mono text-[11px] font-medium tracking-wider text-ink-secondary">
          Lektio
        </span>
      </div>

      <div className="flex h-full shrink-0 items-stretch">
        <button
          type="button"
          onClick={() => void win.minimize().catch(() => undefined)}
          aria-label={t.window.minimize}
          title={t.window.minimize}
          className="flex h-full w-11 items-center justify-center text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => void win.toggleMaximize().catch(() => undefined)}
          aria-label={isMaximized ? t.window.restore : t.window.maximize}
          title={isMaximized ? t.window.restore : t.window.maximize}
          className="flex h-full w-11 items-center justify-center text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
        >
          {isMaximized ? (
            <Copy className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Square className="h-3 w-3" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void win.close().catch(() => undefined)}
          aria-label={t.window.close}
          title={t.window.close}
          className="flex h-full w-11 items-center justify-center text-ink-secondary transition-colors hover:bg-danger-solid hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
