"use client";

import { cn } from "@/lib/utils";
import Sidebar from "@/components/Sidebar";
import { useSidebarStore } from "@/stores/ui";

interface PageLayoutProps {
  children: React.ReactNode;
  /** "default" = scrollable page with padding. "chat" = full-height flex column (no padding). */
  variant?: "default" | "chat";
  className?: string;
}

/**
 * Wraps every protected page with the Sidebar and a `<main>` whose left-margin
 * tracks the collapsed/expanded sidebar state automatically.
 */
export function PageLayout({ children, variant = "default", className }: PageLayoutProps) {
  const collapsed = useSidebarStore((s) => s.collapsed);

  return (
    <div className="flex">
      <Sidebar />
      <main
        style={{ marginLeft: collapsed ? "4rem" : "16rem", transition: "margin-left 0.2s ease-in-out" }}
        className={cn(
          "flex-1 min-w-0",
          variant === "default" && "p-8 min-h-screen",
          variant === "chat" && "flex flex-col h-screen",
          className
        )}
      >
        {children}
      </main>
    </div>
  );
}
