type IncidentSummaryBlockProps = {
  summary: string
}

export function IncidentSummaryBlock({ summary }: IncidentSummaryBlockProps) {
  return (
    <section className="rounded-[var(--radius-card)] bg-iv-surface/50 px-5 py-5 ring-1 ring-white/[0.04] sm:px-6 sm:py-6">
      <div className="flex items-baseline gap-3 border-b border-iv-border/20 pb-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-500/15 text-[11px] font-semibold text-sky-300/90 ring-1 ring-sky-400/15">
          1
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-iv-dim">
            Situation summary
          </p>
          <p className="mt-0.5 text-[11px] text-iv-dim/80">AI-generated from detections</p>
        </div>
      </div>
      <p className="mt-5 text-[15px] leading-[1.75] text-iv-text/95">{summary}</p>
    </section>
  )
}
