import { Card } from '../ui/Card'
import { IncidentDetailHeader } from './IncidentDetailHeader'
import { IncidentSummaryBlock } from './IncidentSummaryBlock'
import { LiveCameraPreview } from './LiveCameraPreview'
import type { Incident } from '../../types/incident'
import { formatShortTime } from '../../lib/format'

type IncidentWorkspacePanelProps = {
  incident: Incident | null
}

export function IncidentWorkspacePanel({ incident }: IncidentWorkspacePanelProps) {
  if (!incident) {
    return (
      <Card
        className="flex min-h-0 flex-1 flex-col items-center justify-center border-white/[0.08] bg-gradient-to-b from-iv-elevated/98 to-iv-elevated/90 py-24 text-center shadow-[0_24px_80px_-20px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.06]"
        padding="xl"
      >
        <div className="max-w-sm rounded-full bg-iv-surface/50 px-5 py-2 text-[10px] font-medium uppercase tracking-[0.14em] text-iv-dim">
          Awaiting selection
        </div>
        <p className="mt-6 text-base font-semibold text-iv-text">No incident selected</p>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-iv-muted">
          Choose an incident from the queue to review details, feed context, and recommended
          response.
        </p>
      </Card>
    )
  }

  return (
    <Card
      className="relative flex min-h-0 flex-1 flex-col gap-10 overflow-y-auto border-white/[0.1] bg-gradient-to-b from-[#1c2230] via-iv-elevated/98 to-iv-elevated/95 shadow-[0_28px_90px_-22px_rgba(0,0,0,0.65),0_0_0_1px_rgba(255,255,255,0.05)_inset] ring-2 ring-sky-400/15"
      padding="xl"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/25 to-transparent"
        aria-hidden
      />
      <IncidentDetailHeader incident={incident} />
      <IncidentSummaryBlock summary={incident.summary} />
      <LiveCameraPreview incident={incident} />

      {incident.evidenceTimeline && incident.evidenceTimeline.length > 0 ? (
        <div className="border-t border-iv-border/20 pt-10">
          <div className="mb-4 flex items-baseline gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-iv-surface/80 text-[11px] font-semibold text-iv-muted ring-1 ring-white/[0.06]">
              3
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-iv-dim">
                Evidence timeline
              </p>
              <p className="mt-0.5 text-[11px] text-iv-dim/80">Detection milestones</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {incident.evidenceTimeline.map((ev, i) => (
              <div
                key={`${ev.at}-${i}`}
                className="min-w-[140px] rounded-lg bg-iv-surface/50 px-3.5 py-2 ring-1 ring-white/[0.04]"
              >
                <p className="text-xs font-medium text-iv-text">{ev.label}</p>
                <p className="mt-1 font-mono text-[10px] text-iv-dim">{formatShortTime(ev.at)}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  )
}
