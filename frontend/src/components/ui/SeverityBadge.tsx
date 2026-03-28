import type { Severity } from '../../types/incident'

const styles: Record<Severity, string> = {
  high: 'bg-sev-high-bg text-red-200/95 border-red-400/18',
  medium: 'bg-sev-med-bg text-orange-100/90 border-orange-400/16',
  low: 'bg-sev-low-bg text-yellow-100/85 border-yellow-400/14',
}

const labels: Record<Severity, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export function SeverityBadge({
  severity,
  className = '',
}: {
  severity: Severity
  className?: string
}) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${styles[severity]} ${className}`}
    >
      {labels[severity]}
    </span>
  )
}
