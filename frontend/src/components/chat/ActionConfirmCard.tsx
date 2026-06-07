"use client";

import ReactMarkdown from "react-markdown";
import { ShieldCheck, X, Loader2, AlertTriangle } from "lucide-react";

interface ActionConfirmCardProps {
  planMarkdown: string;
  onConfirm: () => void;
  onCancel: () => void;
  isConfirming?: boolean;
  actionType?: string; // "scale" | "restart" | "logs" | "list" | "delete" | "apply" | undefined
}

type ActionType = "scale" | "restart" | "logs" | "list" | "delete" | "apply" | "unknown";

const ACTION_META: Record<ActionType, { label: string; badgeClass: string; isDestructive?: boolean }> = {
  scale:   { label: "Scale",   badgeClass: "badge-blue" },
  restart: { label: "Restart", badgeClass: "badge-yellow" },
  logs:    { label: "Logs",    badgeClass: "badge-purple" },
  list:    { label: "List",    badgeClass: "badge-gray" },
  delete:  { label: "Delete",  badgeClass: "badge-red",  isDestructive: true },
  apply:   { label: "Apply",   badgeClass: "badge-green" },
  unknown: { label: "Action",  badgeClass: "badge-gray" },
};

function resolveActionType(raw?: string): ActionType {
  if (!raw) return "unknown";
  const lower = raw.toLowerCase() as ActionType;
  return ACTION_META[lower] ? lower : "unknown";
}

export function ActionConfirmCard({
  planMarkdown,
  onConfirm,
  onCancel,
  isConfirming = false,
  actionType,
}: ActionConfirmCardProps): JSX.Element {
  const resolved = resolveActionType(actionType);
  const meta = ACTION_META[resolved];
  const isDestructive = meta.isDestructive ?? false;

  return (
    <div className="px-6 pb-4 animate-[slideUp_0.2s_ease-out]">
      <div className="card !p-0 overflow-hidden max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700/40">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary-400" />
            <span className="text-sm font-semibold text-dark-100">Action requires confirmation</span>
            {actionType && (
              <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
            )}
          </div>
          <button
            onClick={onCancel}
            disabled={isConfirming}
            className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-800/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Warning bar */}
        <div
          className={`px-4 py-2.5 flex items-center gap-2 text-xs border-b ${
            isDestructive
              ? "bg-danger/10 border-danger/20 text-danger"
              : "bg-warning/10 border-warning/20 text-warning"
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          {isDestructive
            ? "This is a destructive operation and cannot be undone."
            : "This will affect your live infrastructure. Review the plan below."}
        </div>

        {/* Plan body */}
        <div className="px-4 py-3 max-h-64 overflow-y-auto">
          <div className="prose-chat">
            <ReactMarkdown>{planMarkdown}</ReactMarkdown>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-dark-700/40 flex items-center gap-2 bg-dark-900/30">
          <button
            onClick={onConfirm}
            disabled={isConfirming}
            className={`btn-primary text-sm flex items-center gap-2 ${isDestructive ? "!from-red-600/80 !to-red-700/80" : ""}`}
          >
            {isConfirming ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Executing&hellip;
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" /> Confirm &amp; Execute
              </>
            )}
          </button>
          <button onClick={onCancel} disabled={isConfirming} className="btn-secondary text-sm">
            Cancel
          </button>
          <p className="text-xs text-dark-600 ml-auto">This action will be logged.</p>
        </div>
      </div>
    </div>
  );
}
