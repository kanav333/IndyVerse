import type { DashboardIncident, UiSeverity, UiStatus } from "../types/incident";

export const severityStyles: Record<
  UiSeverity,
  { bg: string; text: string; border: string; label: string }
> = {
  critical: {
    bg: "bg-severity-critical/20",
    text: "text-severity-critical",
    border: "border-severity-critical/50",
    label: "CRITICAL",
  },
  high: {
    bg: "bg-severity-high/20",
    text: "text-severity-high",
    border: "border-severity-high/50",
    label: "HIGH",
  },
  medium: {
    bg: "bg-severity-medium/20",
    text: "text-severity-medium",
    border: "border-severity-medium/50",
    label: "MEDIUM",
  },
  low: {
    bg: "bg-severity-low/20",
    text: "text-severity-low",
    border: "border-severity-low/50",
    label: "LOW",
  },
};

export const statusStyles: Record<
  UiStatus,
  { bg: string; text: string; label: string }
> = {
  active: {
    bg: "bg-severity-critical/20",
    text: "text-severity-critical",
    label: "ACTIVE",
  },
  responding: {
    bg: "bg-severity-medium/20",
    text: "text-severity-medium",
    label: "RESPONDING",
  },
  resolved: {
    bg: "bg-success/20",
    text: "text-success",
    label: "RESOLVED",
  },
  "false-positive": {
    bg: "bg-muted",
    text: "text-muted-foreground",
    label: "FALSE POSITIVE",
  },
  escalated: {
    bg: "bg-severity-critical/20",
    text: "text-severity-critical",
    label: "ESCALATED",
  },
  monitoring: {
    bg: "bg-severity-low/20",
    text: "text-severity-low",
    label: "MONITORING",
  },
};

export function formatTime(d: Date) {
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function severityClass(incident: DashboardIncident) {
  return severityStyles[incident.severity];
}

export function statusClass(incident: DashboardIncident) {
  return statusStyles[incident.status];
}

/** Solid fill for confidence bar (matches prior Tailwind pattern). */
export const severityBarFill: Record<UiSeverity, string> = {
  critical: "bg-severity-critical",
  high: "bg-severity-high",
  medium: "bg-severity-medium",
  low: "bg-severity-low",
};
