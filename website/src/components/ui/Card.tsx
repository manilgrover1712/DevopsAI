import { cn } from "@/lib/utils";

export function Card({
  className,
  hover,
  children,
}: {
  className?: string;
  hover?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-dark-700/60 bg-dark-800/70 p-6 shadow-lg shadow-black/30 backdrop-blur-sm",
        hover && "transition-all duration-200 hover:-translate-y-0.5 hover:border-dark-600/70 hover:bg-dark-800",
        className,
      )}
    >
      {children}
    </div>
  );
}
