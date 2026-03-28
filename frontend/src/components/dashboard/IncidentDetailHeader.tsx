import { SeverityBadge } from '../ui/SeverityBadge'
import { StatusBadge } from '../ui/StatusBadge'
import type { Incident } from '../../types/incident'
import { formatTimeAgo } from '../../lib/format'

type IncidentDetailHeaderProps = {
  incident: Incident
}

export function IncidentDetailHeader({ incident }: IncidentDetailHeaderProps) {
  const pct = Math.round(incident.confidence * 100)

  return (
    <header className="space-y-6 border-b border-iv-border/25 pb-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-400/75">
          Incident workspace
        </p>
        <h2 className="mt-3 text-2xl font-semibold leading-[1.2] tracking-tight text-iv-text sm:text-[1.75rem] lg:text-[1.85rem] lg:leading-[1.15]">
          {incident.title}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={incident.severity} />
        <StatusBadge status={incident.status} />
        <span className="ml-0.5 text-[11px] tabular-nums text-iv-dim/90">{pct}% model confidence</span>
      </div>
      <div className="rounded-[var(--radius-card)] bg-iv-surface/55 px-5 py-4 ring-1 ring-white/[0.04]">
        <p className="font-mono text-[10px] tracking-wide text-iv-dim/80">
          ID <span className="text-iv-muted">{incident.id}</span>
        </p>
        <p className="mt-2.5 text-base font-medium leading-snug text-iv-text">
          {incident.locationLabel}
        </p>
        <p className="mt-2.5 text-xs leading-relaxed text-iv-dim">
          Reported <span className="text-iv-muted">{formatTimeAgo(incident.createdAt)}</span>
          <span className="text-iv-border/70"> · </span>
          <span className="text-iv-dim">Camera </span>
          <span className="font-mono text-[11px] text-iv-muted">{incident.cameraId}</span>
        </p>
      </div>
    </header>
  )
}
