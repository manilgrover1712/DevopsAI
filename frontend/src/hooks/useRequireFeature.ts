"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { hasFeature, type Feature } from "@/lib/permissions";

/**
 * Auth guard that also checks feature-level permissions.
 *
 * - Unauthenticated users → redirected to /login (handled by useRequireAuth)
 * - Authenticated users without the required feature → shown a toast and
 *   redirected to /dashboard.
 * - Admin users → always allowed through.
 */
export function useRequireFeature(feature: Feature) {
  const user = useRequireAuth();
  const router = useRouter();

  useEffect(() => {
    if (user && !hasFeature(user, feature)) {
      toast.error(`You don't have access to this feature. Ask an admin to grant "${feature}" access.`);
      router.replace("/dashboard");
    }
  }, [user, feature, router]);

  return user;
}
