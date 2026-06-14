"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { docs, docsSections } from "@/content/docs";
import { cn } from "@/lib/utils";

export function DocsSidebar() {
  const pathname = usePathname();

  return (
    <nav aria-label="Documentation" className="flex flex-col gap-7">
      {docsSections.map((section) => {
        const items = docs.filter((d) => d.section === section);
        if (items.length === 0) return null;
        return (
          <div key={section} className="flex flex-col gap-2">
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-dark-500">
              {section}
            </p>
            <ul className="flex flex-col gap-0.5">
              {items.map((doc) => {
                const href = `/docs/${doc.slug}`;
                const active =
                  pathname === href ||
                  (doc.slug === "getting-started" && pathname === "/docs");
                return (
                  <li key={doc.slug}>
                    <Link
                      href={href}
                      className={cn(
                        "block rounded-lg px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-primary-500/10 font-medium text-primary-200"
                          : "text-dark-400 hover:bg-dark-800/60 hover:text-dark-100",
                      )}
                    >
                      {doc.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
