import { Card } from '../ui/Card'
import { IncidentList } from './IncidentList'
import type { Incident } from '../../types/incident'

type ActiveIncidentsPanelProps = {
  incidents: Incident[]
  selectedId: string | null
  onSelect: (id: string) => void
  activeCount: number
  totalToday: number
}

export function ActiveIncidentsPanel({
  incidents,
  selectedId,
  onSelect,
  activeCount,
  totalToday,
}: ActiveIncidentsPanelProps) {
  return (
    <Card className="relative flex min-h-0 flex-1 flex-col overflow-hidden border-sky-400/15 bg-iv-surface/60 shadow-[0_16px_48px_-16px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.04)] ring-1 ring-white/[0.06] backdrop-blur-sm">
      <div className="absolute left-0 top-0 h-full w-[3px] rounded-l-[var(--radius-card)] bg-gradient-to-b from-sky-400/50 via-sky-500/25 to-transparent opacity-90" aria-hidden />
      <div className="relative flex min-h-0 flex-1 flex-col pl-3">
        <div className="mb-5 shrink-0 rounded-xl bg-gradient-to-br from-sky-500/[0.14] via-iv-surface/40 to-transparent px-4 py-4 ring-1 ring-sky-400/12">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-200/70">
            Incident queue
          </p>
          <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="text-4xl font-semibold tabular-nums leading-none tracking-tight text-iv-text">
              {activeCount}
            </span>
            <span className="pb-0.5 text-[13px] font-medium text-iv-muted">active</span>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-iv-dim">
            <span className="tabular-nums text-iv-muted/90">{totalToday}</span> logged today ·{' '}
            <span className="text-iv-muted/80">tap to open in workspace</span>
          </p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 [-ms-overflow-style:none] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/[0.1] [&::-webkit-scrollbar-thumb]:hover:bg-white/[0.14]">
          <IncidentList
            incidents={incidents}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        </div>
      </div>
    </Card>
  )
}
