import { Badge } from '../ui/Badge'
import type { Incident } from '../../types/incident'

type LiveCameraPreviewProps = {
  incident: Incident | null
}

export function LiveCameraPreview({ incident }: LiveCameraPreviewProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-iv-surface/80 text-[11px] font-semibold text-iv-muted ring-1 ring-white/[0.06]">
          2
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-iv-dim">
            Live context
          </p>
          <p className="mt-0.5 text-[11px] text-iv-dim/80">Camera stream</p>
        </div>
      </div>
      <div className="overflow-hidden rounded-[var(--radius-card)] bg-black/40 ring-1 ring-white/[0.06]">
        <div className="flex items-center justify-between gap-3 border-b border-iv-border/25 bg-iv-surface/35 px-4 py-2.5">
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-iv-dim">
            Feed
          </span>
          {incident ? (
            <div className="flex items-center gap-2">
              <Badge variant="success" className="gap-1.5 py-0.5 opacity-90">
                <span className="h-1.5 w-1.5 rounded-full bg-online/90" />
                Live
              </Badge>
              <span className="hidden max-w-[200px] truncate font-mono text-[10px] text-iv-dim sm:inline">
                {incident.cameraId}
              </span>
            </div>
          ) : null}
        </div>
        <div className="relative aspect-video w-full bg-[radial-gradient(ellipse_70%_60%_at_50%_40%,#1c2330_0%,#080a0e_78%)]">
          <div
            className="absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage: `
              linear-gradient(rgba(91,141,239,0.06) 1px, transparent 1px),
              linear-gradient(90deg, rgba(91,141,239,0.06) 1px, transparent 1px)
            `,
              backgroundSize: '28px 28px',
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-8 text-center">
            <p className="text-sm font-medium text-iv-muted">
              {incident
                ? 'Frame preview placeholder'
                : 'Select an incident to attach feed context'}
            </p>
            <p className="max-w-sm text-xs leading-relaxed text-iv-dim">
              Socket-delivered JPEG/WebRTC preview will render here during the demo.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
