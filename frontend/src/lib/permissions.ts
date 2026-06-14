/**
 * Feature-level permission helpers — SINGLE SOURCE OF TRUTH.
 *
 * To add a new gated feature:
 *   1. Add one entry to FEATURE_DEFINITIONS below.
 *   2. In Sidebar.tsx, set the nav item's `feature` field to the new key.
 *   3. In CommandPalette.tsx, wrap the command in `if (hasFeature(user, "newkey"))`.
 *
 * That's it — the admin permissions grid updates automatically.
 *
 * Admin users always bypass all feature checks. Dashboard, Settings, and the
 * Users admin page are always visible and must NOT be added here.
 */

export const FEATURE_DEFINITIONS = [
  { key: "chat",       label: "AI Chat" },
  { key: "logs",       label: "Log Analyzer" },
  { key: "incidents",  label: "Incidents" },
  { key: "kubernetes", label: "Kubernetes" },
  { key: "aws",        label: "AWS Config" },
  { key: "cost",       label: "AWS Cost" },
  { key: "iam",        label: "IAM Analyzer" },
  { key: "monitoring", label: "Health Monitors" },
] as const;

export type Feature = (typeof FEATURE_DEFINITIONS)[number]["key"];

export const FEATURES: readonly Feature[] = FEATURE_DEFINITIONS.map((f) => f.key);

export const FEATURE_LABELS: Record<Feature, string> = Object.fromEntries(
  FEATURE_DEFINITIONS.map((f) => [f.key, f.label])
) as Record<Feature, string>;

interface PermissionUser {
  role: string;
  permissions?: string[] | null;
}

export function hasFeature(user: PermissionUser | null, feature: Feature): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return (user.permissions ?? []).includes(feature);
}
