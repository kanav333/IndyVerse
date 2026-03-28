import { Card } from '../ui/Card'
import { SeverityBadge } from '../ui/SeverityBadge'
import { StatusBadge } from '../ui/StatusBadge'
import type { Incident } from '../../types/incident'
import { formatTimeAgo } from '../../lib/format'

type IncidentListItemProps = {
  incident: Incident
  selected: boolean
  onSelect: () => void
}

export function IncidentListItem({
  incident,
  selected,
  onSelect,
}: IncidentListItemProps) {
  const pct = Math.round(incident.confidence * 100)

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group w-full rounded-[var(--radius-card)] text-left transition-[transform,box-shadow] active:scale-[0.998] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400/50"
    >
      <Card
        padding="sm"
        className={`relative overflow-hidden transition-[border-color,background-color,box-shadow,ring-color] ${
          selected
            ? 'border-sky-400/40 bg-sky-950/30 ring-2 ring-sky-400/30 shadow-[0_0_0_1px_rgba(125,211,252,0.12)_inset,0_12px_40px_-12px_rgba(14,165,233,0.2)]'
            : 'border-iv-border/60 bg-iv-elevated/40 hover:border-white/[0.12] hover:bg-iv-elevated-hover/55'
        }`}
      >
        {selected ? (
          <div
            className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.5)]"
            aria-hidden
          />
        ) : null}
        <div className={selected ? 'pl-3' : 'pl-0.5'}>
          <h3 className="line-clamp-2 pr-1 text-[14px] font-semibold leading-snug tracking-tight text-iv-text">
            {incident.title}
          </h3>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
          </div>
          <p className="mt-2 line-clamp-1 text-[11px] leading-snug text-iv-muted/85">
            {incident.locationLabel}
          </p>
          <p className="mt-2 border-t border-iv-border/25 pt-2 font-mono text-[10px] tabular-nums tracking-wide text-iv-dim/70">
            <span>{incident.id}</span>
            <span className="mx-1.5 text-iv-border/60">·</span>
            <span>{formatTimeAgo(incident.createdAt)}</span>
            <span className="mx-1.5 text-iv-border/60">·</span>
            <span>{pct}%</span>
          </p>
        </div>
      </Card>
    </button>
  )
}
