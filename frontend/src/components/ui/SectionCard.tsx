import { LucideIcon } from "lucide-react";

/** `.card` with a standardized section-title header row and optional action slot. */
export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="card">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="section-title">
            {Icon && <Icon className="w-4 h-4 text-primary-400" />}
            {title}
          </h2>
          {description && <p className="text-xs text-dark-400 mt-1">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
