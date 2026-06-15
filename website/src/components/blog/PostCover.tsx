import { Badge } from "@/components/ui/Badge";
import { tagMeta } from "@/content/blog";
import { cn } from "@/lib/utils";

const gradients: Record<string, string> = {
  primary: "from-primary-600/40 via-primary-700/10",
  cyan: "from-ccyan/35 via-info/10",
  purple: "from-cpurple/35 via-primary-700/10",
  info: "from-info/35 via-primary-700/10",
};

export function PostCover({
  title,
  tag,
  className,
  monogram,
}: {
  title: string;
  tag: string;
  className?: string;
  monogram?: string;
}) {
  const tone = tagMeta[tag]?.tone ?? "primary";
  const letter = (monogram ?? title.charAt(0)).toUpperCase();

  return (
    <div className={cn("relative overflow-hidden bg-dark-950", className)}>
      <div className={cn("absolute inset-0 bg-gradient-to-br to-transparent", gradients[tone])} />
      <div className="grid-bg absolute inset-0 opacity-25" aria-hidden />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-8 -right-2 select-none text-[10rem] font-bold leading-none text-white/[0.06]"
      >
        {letter}
      </span>
      <div className="absolute left-4 top-4">
        <Badge tone={tone as "primary" | "cyan" | "purple" | "info"}>{tag}</Badge>
      </div>
    </div>
  );
}
