import Link from "next/link";
import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/content/site";

export function Logo({
  className,
  wordmark = true,
  href = "/",
}: {
  className?: string;
  wordmark?: boolean;
  href?: string | null;
}) {
  const inner = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 shadow-lg shadow-primary-600/30">
        <Bot className="h-5 w-5 text-white" />
      </span>
      {wordmark ? (
        <span className="text-[17px] font-semibold tracking-tight text-dark-50">
          {siteConfig.shortName}
          <span className="text-primary-400"> AI</span>
        </span>
      ) : null}
    </span>
  );

  if (href === null) return inner;
  return (
    <Link href={href} aria-label={`${siteConfig.name} home`} className="inline-flex">
      {inner}
    </Link>
  );
}
