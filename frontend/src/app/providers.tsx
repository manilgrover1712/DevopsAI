"use client";

import dynamic from "next/dynamic";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { useState, useEffect } from "react";
import { useThemeStore } from "@/stores/theme";
import { useAuthStore } from "@/stores/auth";
import { initSidebar, initDashboardLayout } from "@/stores/ui";

const CommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => ({ default: m.CommandPalette })),
  { ssr: false }
);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  useEffect(() => {
    useThemeStore.getState().initialize();
    useAuthStore.getState().initialize();
    initSidebar();
    initDashboardLayout();
    if (localStorage.getItem("token")) {
      useAuthStore.getState().fetchUser();
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <CommandPalette />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "rgb(var(--dark-800))",
            color: "rgb(var(--dark-100))",
            border: "1px solid rgb(var(--dark-700))",
          },
          success: { iconTheme: { primary: "rgb(var(--c-success))", secondary: "rgb(var(--dark-800))" } },
          error: { iconTheme: { primary: "rgb(var(--c-danger))", secondary: "rgb(var(--dark-800))" } },
        }}
      />
    </QueryClientProvider>
  );
}
