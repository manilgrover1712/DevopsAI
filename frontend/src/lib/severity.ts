/**
 * Shared severity / status → style helpers.
 * Single source of truth replacing the per-page color maps
 * (dashboard SEVERITY_COLORS, logs SEV_BAR/SEV_BADGE, incidents STAT_STYLES).
 * Token classes only — no hex literals.
 */

function norm(s: string): string {
  return (s || "").toLowerCase();
}

/** Badge layer class for a log/incident severity. */
export function severityBadgeClass(severity: string): string {
  switch (norm(severity)) {
    case "critical":
    case "error":
      return "badge badge-red";
    case "high":
    case "warning":
    case "warn":
      return "badge badge-orange";
    case "medium":
      return "badge badge-yellow";
    case "low":
    case "debug":
      return "badge badge-gray";
    case "info":
      return "badge badge-blue";
    default:
      return "badge badge-gray";
  }
}

/** Solid accent class (left border / bar) for a severity. */
export function severityBarClass(severity: string): string {
  switch (norm(severity)) {
    case "critical":
    case "error":
      return "bg-danger";
    case "high":
    case "warning":
    case "warn":
      return "bg-corange";
    case "medium":
      return "bg-warning";
    case "info":
      return "bg-info";
    case "low":
    case "debug":
    default:
      return "bg-dark-500";
  }
}

/** Small dot indicator class for a severity. */
export function severityDotClass(severity: string): string {
  return severityBarClass(severity);
}

/** Text color class for a severity. */
export function severityTextClass(severity: string): string {
  switch (norm(severity)) {
    case "critical":
    case "error":
      return "text-danger";
    case "high":
    case "warning":
    case "warn":
      return "text-corange";
    case "medium":
      return "text-warning";
    case "info":
      return "text-info";
    default:
      return "text-dark-400";
  }
}

/** Badge class for a Kubernetes-style resource status (promoted from kubernetes/page.tsx). */
export function statusBadgeClass(status: string): string {
  const s = status || "";
  if (["Running", "Succeeded", "Available", "Ready", "Active", "Bound", "healthy"].some((k) => s.includes(k)))
    return "badge badge-green";
  if (["CrashLoopBackOff", "OOMKilled", "Error", "Failed", "NotReady", "Terminating"].some((k) => s.includes(k)))
    return "badge badge-red";
  if (["Pending", "Progressing", "ContainerCreating"].some((k) => s.includes(k))) return "badge badge-yellow";
  if (["ImagePullBackOff", "ErrImagePull"].some((k) => s.includes(k))) return "badge badge-orange";
  return "badge badge-gray";
}

/** Badge class for an incident status. */
export function incidentStatusBadgeClass(status: string): string {
  switch (norm(status)) {
    case "open":
      return "badge badge-red";
    case "investigating":
      return "badge badge-orange";
    case "identified":
      return "badge badge-yellow";
    case "monitoring":
      return "badge badge-blue";
    case "resolved":
      return "badge badge-green";
    default:
      return "badge badge-gray";
  }
}
