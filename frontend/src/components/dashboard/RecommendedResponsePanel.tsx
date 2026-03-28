import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { ResponderRecommendationList } from './ResponderRecommendationList'
import { DestinationRecommendation } from './DestinationRecommendation'
import { IncidentActionBar } from './IncidentActionBar'
import type { Incident } from '../../types/incident'

function PlayIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7z" />
    </svg>
  )
}

type RecommendedResponsePanelProps = {
  incident: Incident | null
}

export function RecommendedResponsePanel({
  incident,
}: RecommendedResponsePanelProps) {
  if (!incident) {
    return (
      <Card
        className="flex min-h-0 flex-1 flex-col justify-center border-iv-border/45 bg-iv-surface/50 py-20 text-center shadow-[0_12px_40px_-16px_rgba(0,0,0,0.35)] ring-1 ring-white/[0.04]"
        padding="lg"
      >
        <p className="text-sm font-medium text-iv-muted">No incident selected</p>
        <p className="mx-auto mt-2 max-w-[240px] text-xs leading-relaxed text-iv-dim">
          Actions and routing appear when you select a queue item.
        </p>
      </Card>
    )
  }

  return (
    <Card
      className="flex min-h-0 flex-1 flex-col gap-0 overflow-y-auto border-iv-border/45 bg-iv-surface/50 shadow-[0_16px_48px_-18px_rgba(0,0,0,0.4)] ring-1 ring-white/[0.05]"
      padding="lg"
    >
      <header className="mb-5 border-b border-iv-border/25 pb-4">
        <h2 className="text-sm font-semibold tracking-tight text-iv-text">Response playbook</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-iv-dim">
          Act on the selection, then use dispatch guidance below.
        </p>
      </header>

      <div className="rounded-xl bg-iv-elevated/45 p-4 ring-1 ring-white/[0.04]">
        <IncidentActionBar withTopDivider={false} />
      </div>

      <section className="mt-6 rounded-xl bg-iv-elevated/35 p-4 ring-1 ring-white/[0.04]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-iv-dim">
          Dispatch plan
        </p>
        <p className="mt-1 text-[11px] text-iv-dim/80">Suggested resources and destination</p>
        <div className="mt-4 space-y-4">
          <div>
            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.1em] text-iv-dim/90">
              Units
            </p>
            <ResponderRecommendationList responders={incident.responders} />
          </div>
          <div className="border-t border-iv-border/20 pt-4">
            <DestinationRecommendation hospital={incident.hospital} className="border-0 p-0 ring-0" />
          </div>
        </div>
      </section>

      <section className="mt-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-iv-dim">Notes</p>
        <p className="mt-2 text-[13px] leading-relaxed text-iv-muted/95">{incident.rationale}</p>
      </section>

      <div className="mt-6 flex flex-col gap-2.5 rounded-xl bg-iv-elevated/30 px-4 py-3.5 ring-1 ring-white/[0.03] sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-iv-dim">Voice alert</p>
          <p className="mt-0.5 text-[11px] text-iv-dim/85">ElevenLabs preview (demo)</p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0"
          aria-label="Play voice alert"
        >
          <PlayIcon />
          Play
        </Button>
      </div>
    </Card>
  )
}
