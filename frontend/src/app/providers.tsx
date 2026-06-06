"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { useState } from "react";
import { useEffect } from "react";
import { useThemeStore } from "@/stores/theme";
import { useAuthStore } from "@/stores/auth";
import { initSidebar } from "@/stores/ui";
import { CommandPalette } from "@/components/CommandPalette";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const { initialize: initializeTheme } = useThemeStore();
  const { initialize: initializeAuth } = useAuthStore();

  useEffect(() => {
    initializeTheme();
    initializeAuth();
    initSidebar();
    if (typeof window !== "undefined" && localStorage.getItem("token")) {
      useAuthStore.getState().fetchUser();
    }
  }, [initializeAuth, initializeTheme]);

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
