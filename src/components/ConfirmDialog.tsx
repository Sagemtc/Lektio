'use client';

import { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const result = dialog.returnValue;
    dialog.returnValue = '';
    if (result === 'confirm') {
      onConfirm();
    } else {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onClose={handleClose}
    >
      <div className="p-6">
        <h1
          id="confirm-dialog-title"
          className="text-lg font-semibold text-ink"
        >
          {title}
        </h1>
        <p
          id="confirm-dialog-desc"
          className="mt-2 text-sm leading-relaxed text-ink-secondary"
        >
          {description}
        </p>

        <form
          method="dialog"
          className="mt-6 flex flex-wrap justify-end gap-3"
        >
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="min-h-11 rounded-[6px] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            value="confirm"
            className={
              destructive
                ? 'min-h-11 rounded-[6px] bg-danger-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-danger-solid-hover'
                : 'min-h-11 rounded-[6px] bg-accent-solid px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-solid-hover'
            }
          >
            {confirmLabel}
          </button>
        </form>
      </div>
    </dialog>
  );
}
