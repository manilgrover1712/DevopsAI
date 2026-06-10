"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth";

/**
 * Centralizes the client-side auth guard that every protected page repeats:
 * redirect to /login when there's no token, otherwise hydrate the user.
 *
 * Note: the JWT lives in localStorage, which a Next.js server middleware can't
 * read, so route protection has to run client-side. This hook is the single
 * source of that logic; the axios 401-interceptor (lib/api.ts) remains the
 * source of truth for token expiry.
 */
export function useRequireAuth() {
  const router = useRouter();
  const { fetchUser, user } = useAuthStore();

  useEffect(() => {
    if (typeof window !== "undefined" && !localStorage.getItem("token")) {
      router.push("/login");
      return;
    }
    fetchUser();
  }, [fetchUser, router]);

  return user;
}
