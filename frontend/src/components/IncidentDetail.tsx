import { Clock, LayoutDashboard, MapPin, Radio, Video } from "lucide-react";
import { cn } from "../lib/utils";
import type { DashboardIncident } from "../types/incident";
import { formatTime, severityStyles, statusStyles } from "../styles/labels";

export function IncidentDetail({ incident }: { incident: DashboardIncident | null }) {
  if (!incident) {
    return (
      <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <LayoutDashboard className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm">Select an incident to view details</p>
          </div>
        </div>
      </div>
    );
  }

  const t = severityStyles[incident.severity];
  const n = statusStyles[incident.status];
  const cam = incident.cameraId ?? "IND-MC-04";

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      <div className="p-4 border-b border-border">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-lg font-semibold text-foreground">{incident.type}</h2>
              <span className={cn("px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide", t.bg, t.text)}>
                {t.label}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{incident.id}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("px-2.5 py-1 rounded text-xs font-medium", n.bg, n.text)}>
              {n.label}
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
            <span>{formatTime(incident.timestamp)}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="relative aspect-video bg-secondary rounded-lg overflow-hidden border border-border">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <Video className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
              <p className="text-xs text-muted-foreground">Live Camera Feed</p>
              <p className="text-[10px] text-muted-foreground/70 mt-1">Camera {cam}</p>
            </div>
          </div>
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2 py-1 bg-black/60 backdrop-blur-sm rounded text-xs text-white">
              <Radio className="h-3 w-3" />
              <span>LIVE</span>
              <span className="h-2 w-2 bg-severity-critical rounded-full animate-pulse" />
            </div>
          </div>
          <div className="absolute bottom-3 right-3 text-[10px] font-mono text-white/70 bg-black/60 backdrop-blur-sm px-2 py-1 rounded">
            {new Date().toLocaleTimeString()}
          </div>
        </div>

        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            AI Analysis
          </h3>
          <p className="text-sm text-foreground leading-relaxed">{incident.summary}</p>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Evidence Detected
          </h3>
          <div className="flex flex-wrap gap-2">
            {incident.evidence.map((e, n) => (
              <span
                key={n}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-medium border",
                  t.bg,
                  t.text,
                  t.border
                )}
              >
                {e}
              </span>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Timeline
          </h3>
          <div className="space-y-3">
            {incident.timeline.map((row, idx) => (
              <div key={idx} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div
                    className={cn(
                      "h-2 w-2 rounded-full",
                      idx === 0 ? "bg-severity-critical" : "bg-muted-foreground/50"
                    )}
                  />
                  {idx < incident.timeline.length - 1 && (
                    <div className="w-px flex-1 bg-border mt-1" />
                  )}
                </div>
                <div className="flex-1 pb-3">
                  <p className="text-sm text-foreground">{row.event}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {row.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
