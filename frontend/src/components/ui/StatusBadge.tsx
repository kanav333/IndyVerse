import type { IncidentStatus } from '../../types/incident'
import { incidentStatusLabel } from '../../lib/incidentCopy'

const styles: Record<IncidentStatus, string> = {
  active: 'bg-emerald-500/10 text-emerald-100/90 border-emerald-400/18',
  responding: 'bg-sky-500/10 text-sky-100/88 border-sky-400/16',
  false_positive: 'bg-zinc-500/10 text-zinc-300/90 border-zinc-500/20',
  resolved: 'bg-slate-500/10 text-slate-300/90 border-slate-500/18',
  needs_review: 'bg-amber-500/10 text-amber-100/88 border-amber-400/18',
  closed: 'bg-zinc-600/12 text-zinc-400/90 border-zinc-500/16',
}

export function StatusBadge({
  status,
  className = '',
}: {
  status: IncidentStatus
  className?: string
}) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-[0.04em] ${styles[status]} ${className}`}
    >
      {incidentStatusLabel[status]}
    </span>
  )
}
