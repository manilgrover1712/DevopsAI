"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Right-side detail drawer with overlay, Escape-to-close, and a sticky
 * chat-style header. Standard widths end the per-page drift.
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  width = "lg",
  headerActions,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  width?: "md" | "lg";
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={cn(
          "relative h-full w-full bg-dark-950 border-l border-dark-700/50 shadow-2xl flex flex-col",
          "animate-[drawerIn_200ms_ease-out]",
          width === "lg" ? "max-w-2xl" : "max-w-xl"
        )}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex items-start justify-between gap-4 px-6 py-3.5 border-b border-dark-700/50 bg-dark-900/40 backdrop-blur-sm flex-shrink-0">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-dark-100 truncate">{title}</div>
            {subtitle && <div className="text-xs text-dark-400 mt-0.5 truncate">{subtitle}</div>}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {headerActions}
            <button
              onClick={onClose}
              className="text-dark-500 hover:text-dark-200 p-1.5 rounded-lg hover:bg-dark-800/40 transition-colors"
              aria-label="Close panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <footer className="flex items-center justify-between gap-2 px-6 py-4 border-t border-dark-700/50 bg-dark-900/40 flex-shrink-0">
            {footer}
          </footer>
        )}
      </aside>
    </div>
  );
}
