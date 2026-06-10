import { AlertTriangle } from "lucide-react";

/** Consistent inline error display with an optional retry action. */
export function ErrorCard({
  message = "Something went wrong.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="card border-danger/20 bg-danger/[0.06] flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-danger flex-shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="text-sm text-dark-100">{message}</p>
        {onRetry && (
          <button onClick={onRetry} className="btn-secondary text-xs mt-3">
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
