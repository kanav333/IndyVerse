"use client"

import { cn } from "@/lib/utils"
import type { Incident } from "@/lib/incidents"
import { severityConfig, statusConfig, formatTimeAgo } from "./incident-card"
import {
  Camera,
  MapPin,
  Clock,
  AlertCircle,
  ChevronRight,
  Video,
} from "lucide-react"

interface IncidentDetailProps {
  incident: Incident | null
}

export function IncidentDetail({ incident }: IncidentDetailProps) {
  if (!incident) {
    return (
      <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <AlertCircle className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm">Select an incident to view details</p>
          </div>
        </div>
      </div>
    )
  }

  const severity = severityConfig[incident.severity]
  const status = statusConfig[incident.status]

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-lg font-semibold text-foreground">{incident.type}</h2>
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
            <p className="text-sm text-muted-foreground">{incident.id}</p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium",
                status.bg,
                status.text
              )}
            >
              {status.label}
            </span>
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-secondary rounded">
              <span className="text-xs text-muted-foreground">Confidence:</span>
              <span className="text-xs font-semibold text-foreground">{incident.confidence}%</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4" />
            <span>{incident.locationDetail}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="h-4 w-4" />
            <span>{formatTimeAgo(incident.timestamp)}</span>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Camera Preview */}
        <div className="relative aspect-video bg-secondary rounded-lg overflow-hidden border border-border">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <Video className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
              <p className="text-xs text-muted-foreground">Live Camera Feed</p>
              <p className="text-[10px] text-muted-foreground/70 mt-1">Camera IND-MC-04</p>
            </div>
          </div>
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2 py-1 bg-black/60 backdrop-blur-sm rounded text-xs text-white">
              <Camera className="h-3 w-3" />
              <span>LIVE</span>
              <span className="h-2 w-2 bg-severity-critical rounded-full animate-pulse" />
            </div>
          </div>
          <div className="absolute bottom-3 right-3 text-[10px] font-mono text-white/70 bg-black/60 backdrop-blur-sm px-2 py-1 rounded">
            {new Date().toLocaleTimeString()}
          </div>
        </div>

        {/* AI Summary */}
        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            AI Analysis
          </h3>
          <p className="text-sm text-foreground leading-relaxed">{incident.summary}</p>
        </div>

        {/* Evidence Chips */}
        <div>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Evidence Detected
          </h3>
          <div className="flex flex-wrap gap-2">
            {incident.evidence.map((item, index) => (
              <span
                key={index}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-medium border",
                  severity.bg,
                  severity.text,
                  severity.border
                )}
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Timeline */}
        <div>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Timeline
          </h3>
          <div className="space-y-3">
            {incident.timeline.map((entry, index) => (
              <div key={index} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className={cn("h-2 w-2 rounded-full", index === 0 ? "bg-severity-critical" : "bg-muted-foreground/50")} />
                  {index < incident.timeline.length - 1 && (
                    <div className="w-px flex-1 bg-border mt-1" />
                  )}
                </div>
                <div className="flex-1 pb-3">
                  <p className="text-sm text-foreground">{entry.event}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {entry.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
