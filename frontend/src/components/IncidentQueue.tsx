import { Activity, MapPin, RefreshCw, Clock, AlertTriangle, AlertCircle } from "lucide-react";
import { cn } from "../lib/utils";
import type { DashboardIncident } from "../types/incident";
import { formatTime, severityBarFill, severityStyles, statusStyles } from "../styles/labels";

function IncidentRow({
  incident,
  isSelected,
  onClick,
}: {
  incident: DashboardIncident;
  isSelected: boolean;
  onClick: () => void;
}) {
  const r = severityStyles[incident.severity];
  const i = statusStyles[incident.status];

  return (
    <button
      type="button"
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
          <div className={cn("p-1.5 rounded", r.bg)}>
            {incident.severity === "critical" ? (
              <AlertTriangle className={cn("h-4 w-4", r.text)} />
            ) : (
              <AlertCircle className={cn("h-4 w-4", r.text)} />
            )}
          </div>
          <div>
            <h3 className="font-medium text-sm text-foreground">{incident.type}</h3>
            <p className="text-xs text-muted-foreground">{incident.id}</p>
          </div>
        </div>
        <span className={cn("px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide", r.bg, r.text)}>
          {r.label}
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
            <span>{formatTime(incident.timestamp)}</span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className={cn("px-2 py-0.5 rounded text-[10px] font-medium", i.bg, i.text)}>
            {i.label}
          </span>
          <div className="flex items-center gap-1.5">
            <div className="h-1.5 w-16 bg-secondary rounded-full overflow-hidden">
              <div
                className={cn("h-full rounded-full", severityBarFill[incident.severity])}
                style={{ width: `${incident.confidence}%` }}
              />
            </div>
            <span className="text-[10px] text-muted-foreground font-mono">{incident.confidence}%</span>
          </div>
        </div>
      </div>
    </button>
  );
}

export function IncidentQueue({
  incidents,
  selectedId,
  onSelect,
  onRefresh,
}: {
  incidents: DashboardIncident[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh?: () => void;
}) {
  // Show active/responding incidents first so new danger cards are obvious.
  const displayIncidents = [...incidents].sort((a, b) => {
    const aHot = a.status === "active" || a.status === "responding";
    const bHot = b.status === "active" || b.status === "responding";
    if (aHot !== bHot) return aHot ? -1 : 1;
    return b.timestamp.getTime() - a.timestamp.getTime();
  });

  const activeCount = incidents.filter(
    (x) => x.status === "active" || x.status === "responding"
  ).length;

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Activity className="h-5 w-5 text-severity-critical" />
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-severity-critical rounded-full animate-pulse" />
            </div>
            <h2 className="font-semibold text-foreground">System Status</h2>
          </div>
          <button
            type="button"
            onClick={() => onRefresh?.()}
            className="p-1.5 rounded-md hover:bg-accent transition-colors"
            aria-label="Refresh incidents"
          >
            <RefreshCw className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="px-2 py-1 bg-severity-critical/20 text-severity-critical rounded font-medium">
            {activeCount} Active
          </span>
          <span className="text-muted-foreground">{displayIncidents.length} Total</span>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {displayIncidents.map((inc) => (
          <IncidentRow
            key={inc.id}
            incident={inc}
            isSelected={selectedId === inc.id}
            onClick={() => onSelect(inc.id)}
          />
        ))}
      </div>
    </div>
  );
}
