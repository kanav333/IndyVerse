import { Button } from '../ui/Button'

type IncidentActionBarProps = {
  disabled?: boolean
  className?: string
  withTopDivider?: boolean
}

export function IncidentActionBar({
  disabled,
  className = '',
  withTopDivider = true,
}: IncidentActionBarProps) {
  return (
    <div
      className={`${withTopDivider ? 'border-t border-iv-border/40 pt-6' : ''} ${className}`}
    >
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-iv-dim">
        Decision
      </p>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        <Button
          variant="primary"
          className="min-h-[40px] flex-1 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.45)] sm:min-w-[148px] sm:flex-none"
          disabled={disabled}
          onClick={() => {
            /* operator workflow — wire to API later */
          }}
        >
          Confirm incident
        </Button>
        <Button
          variant="secondary"
          className="min-h-[40px] flex-1 sm:min-w-[148px] sm:flex-none"
          disabled={disabled}
          onClick={() => {}}
        >
          False positive
        </Button>
        <Button
          variant="ghost"
          className="min-h-[40px] flex-1 border border-iv-border/50 sm:flex-none"
          disabled={disabled}
          onClick={() => {}}
        >
          Close
        </Button>
      </div>
    </div>
  )
}
