"use client";

import { AlertTriangle, X } from "lucide-react";

/** Reusable modal confirmation dialog. Render conditionally on `open`. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="card max-w-md w-full !p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {destructive && <AlertTriangle className="w-5 h-5 text-danger" />}
            <h3 className="text-base font-semibold text-dark-100">{title}</h3>
          </div>
          <button
            onClick={onCancel}
            className="text-dark-500 hover:text-dark-200 p-1 rounded-lg hover:bg-dark-800/40"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {message && <div className="mt-3 text-sm text-dark-300">{message}</div>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onCancel} className="btn-secondary text-sm" disabled={loading}>
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`text-sm ${destructive ? "btn-danger" : "btn-primary"}`}
          >
            {loading ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
