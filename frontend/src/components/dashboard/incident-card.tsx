"use client"

import { cn } from "@/lib/utils"
import type { Incident, Severity, IncidentStatus } from "@/lib/incidents"
import { AlertTriangle, Activity, Clock, MapPin } from "lucide-react"

interface IncidentCardProps {
  incident: Incident
  isSelected: boolean
  onClick: () => void
}

const severityConfig: Record<Severity, { bg: string; text: string; border: string; label: string }> = {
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
}

const statusConfig: Record<IncidentStatus, { bg: string; text: string; label: string }> = {
  active: { bg: "bg-severity-critical/20", text: "text-severity-critical", label: "ACTIVE" },
  responding: { bg: "bg-severity-medium/20", text: "text-severity-medium", label: "RESPONDING" },
  resolved: { bg: "bg-success/20", text: "text-success", label: "RESOLVED" },
  "false-positive": { bg: "bg-muted", text: "text-muted-foreground", label: "FALSE POSITIVE" },
}

function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ago`
}

export function IncidentCard({ incident, isSelected, onClick }: IncidentCardProps) {
  const severity = severityConfig[incident.severity]
  const status = statusConfig[incident.status]

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left p-4 rounded-lg border transition-all duration-200",
        "hover:bg-accent/50 focus:outline-none focus:ring-2 focus:ring-primary/50",
        isSelected
          ? "bg-accent border-primary/50 ring-1 ring-primary/30"
          : "bg-card border-border hover:border-border/80"
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <div className={cn("p-1.5 rounded", severity.bg)}>
            {incident.severity === "critical" ? (
              <AlertTriangle className={cn("h-4 w-4", severity.text)} />
            ) : (
              <Activity className={cn("h-4 w-4", severity.text)} />
            )}
          </div>
          <div>
            <h3 className="font-medium text-sm text-foreground">{incident.type}</h3>
            <p className="text-xs text-muted-foreground">{incident.id}</p>
          </div>
        </div>
        <span
          className={cn(
            "px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide",
            severity.bg,
            severity.text
          )}
        >
          {severity.label}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            <span>{incident.location}</span>
          </div>
          <div className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            <span>{formatTimeAgo(incident.timestamp)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "px-2 py-0.5 rounded text-[10px] font-medium",
                status.bg,
                status.text
              )}
            >
              {status.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-1.5 w-16 bg-secondary rounded-full overflow-hidden">
              <div
                className={cn("h-full rounded-full", severity.bg.replace("/20", ""))}
                style={{ width: `${incident.confidence}%` }}
              />
            </div>
            <span className="text-[10px] text-muted-foreground font-mono">
              {incident.confidence}%
            </span>
          </div>
        </div>
      </div>
    </button>
  )
}

export { severityConfig, statusConfig, formatTimeAgo }
