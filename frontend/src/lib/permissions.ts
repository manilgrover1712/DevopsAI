/**
 * Feature-level permission helpers.
 *
 * Admin users always have full access — they bypass feature checks entirely.
 * Viewer users need the feature key present in their `permissions` array.
 */

export const FEATURES = [
  "chat",
  "logs",
  "incidents",
  "kubernetes",
  "aws",
  "cost",
] as const;

export type Feature = (typeof FEATURES)[number];

export const FEATURE_LABELS: Record<Feature, string> = {
  chat: "AI Chat",
  logs: "Log Analyzer",
  incidents: "Incidents",
  kubernetes: "Kubernetes",
  aws: "AWS Config",
  cost: "AWS Cost",
};

interface PermissionUser {
  role: string;
  permissions?: string[] | null;
}

export function hasFeature(user: PermissionUser | null, feature: Feature): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return (user.permissions ?? []).includes(feature);
}
