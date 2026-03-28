import type { HTMLAttributes } from 'react'
import type { HospitalRecommendation } from '../../types/incident'

type DestinationRecommendationProps = {
  hospital: HospitalRecommendation
} & Pick<HTMLAttributes<HTMLDivElement>, 'className'>

export function DestinationRecommendation({
  hospital,
  className = '',
}: DestinationRecommendationProps) {
  return (
    <div className={`rounded-[var(--radius-card)] bg-gradient-to-br from-sky-500/[0.08] to-transparent px-4 py-4 ring-1 ring-sky-400/12 ${className}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-iv-dim">Route to</p>
      <p className="mt-2 text-[15px] font-semibold leading-snug text-iv-text">{hospital.primary}</p>
      {hospital.backup ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-iv-dim">
          Backup <span className="text-iv-muted">{hospital.backup}</span>
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-1 border-t border-iv-border/20 pt-4">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-iv-dim">ETA</p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight text-sky-200/85">
            ~{hospital.etaMinutes}
            <span className="ml-1 text-base font-medium text-iv-muted">min</span>
          </p>
        </div>
        <span className="mb-1 text-[10px] text-iv-dim/70">Mock routing</span>
      </div>
    </div>
  )
}
