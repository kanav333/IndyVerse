import type { IncidentStatus } from '../../types/incident'
import { incidentStatusLabel } from '../../lib/incidentCopy'

const styles: Record<IncidentStatus, string> = {
  active:
    'bg-red-950/50 text-red-100/95 border-red-500/35 font-semibold uppercase tracking-[0.06em]',
  responding:
    'bg-amber-600/28 text-amber-50/95 border-amber-500/35 font-semibold uppercase tracking-[0.06em]',
  false_positive: 'bg-zinc-500/10 text-zinc-300/90 border-zinc-500/20',
  resolved:
    'bg-emerald-950/35 text-emerald-100/90 border-emerald-500/28 font-medium tracking-[0.04em]',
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
