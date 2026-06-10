import { LucideIcon, Inbox } from "lucide-react";

/** Consistent empty-state placeholder with optional icon and action. */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16">
      <div className="w-14 h-14 rounded-2xl bg-dark-800/60 border border-dark-700/40 flex items-center justify-center mb-4">
        <Icon className="w-6 h-6 text-dark-400" />
      </div>
      <h3 className="text-sm font-semibold text-dark-100">{title}</h3>
      {description && <p className="text-sm text-dark-400 mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
