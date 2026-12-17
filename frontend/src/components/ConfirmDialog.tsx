interface ConfirmDialogProps {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-overlay px-4" onClick={onCancel}>
      <div
        className="w-full max-w-sm bg-canvas-surface rounded-md flyout-shadow p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-text-primary">{title}</h3>
        {message && <p className="text-sm text-text-secondary mt-1.5">{message}</p>}
        <div className="flex justify-end gap-2 mt-5">
          <button
            onClick={onCancel}
            className="text-sm font-medium text-destructive-text border-2 border-destructive-text rounded-full px-4 py-1 hover:bg-destructive-bg transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            autoFocus
            className={`text-sm font-medium text-on-brand border-2 border-transparent rounded-full px-4 py-1 ${
              danger ? 'bg-destructive-text hover:opacity-90' : 'bg-brand hover:bg-brand-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
