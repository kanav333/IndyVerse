import { Card } from '../ui/Card'
import { SeverityBadge } from '../ui/SeverityBadge'
import { StatusBadge } from '../ui/StatusBadge'
import type { ActivityEntry } from '../../types/incident'
import { formatShortTime } from '../../lib/format'

type RecentActivityTableProps = {
  entries: ActivityEntry[]
  onRowClick?: (incidentId: string) => void
}

export function RecentActivityTable({
  entries,
  onRowClick,
}: RecentActivityTableProps) {
  return (
    <Card
      padding="none"
      className="overflow-hidden border-iv-border/55 bg-iv-elevated/75 shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset,0_12px_40px_-24px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.06]"
    >
      <div className="flex items-start gap-3 border-b border-iv-border/35 bg-iv-bg/40 px-5 py-3.5 lg:gap-4 lg:px-6 lg:py-4">
        <span
          className="mt-0.5 h-9 w-1 shrink-0 rounded-full bg-gradient-to-b from-sky-400/90 to-blue-600/70 shadow-[0_0_12px_-2px_rgba(91,141,239,0.45)]"
          aria-hidden
        />
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-[13px] font-semibold tracking-tight text-iv-text">
            Recent Activity
          </h2>
        </div>
      </div>
      <div className="overflow-x-auto bg-[linear-gradient(180deg,rgba(12,14,18,0.5)_0%,rgba(20,24,32,0.35)_100%)]">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-iv-border/30 bg-white/[0.04]">
              <th className="whitespace-nowrap px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-iv-muted lg:px-6">
                ID
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-iv-muted lg:px-6">
                Type
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-iv-muted lg:px-6">
                Severity
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-iv-muted lg:px-6">
                Status
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-iv-muted lg:px-6">
                Destination
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-right text-[10px] font-semibold uppercase tracking-[0.08em] text-iv-muted lg:px-6">
                Time
              </th>
            </tr>
          </thead>
          <tbody className="text-[13px]">
            {entries.map((row) => {
              const idCell = row.incidentId ?? row.id
              const clickable = Boolean(row.incidentId && onRowClick)
              return (
                <tr
                  key={row.id}
                  className={`border-b border-white/[0.05] transition-colors odd:bg-white/[0.015] even:bg-transparent ${clickable ? 'cursor-pointer hover:bg-sky-500/[0.06]' : ''}`}
                  onClick={() => {
                    if (row.incidentId && onRowClick) onRowClick(row.incidentId)
                  }}
                >
                  <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-iv-text/92 lg:px-6">
                    {idCell}
                  </td>
                  <td className="max-w-[200px] px-5 py-3 text-iv-text/88 lg:px-6">
                    {row.typeLabel}
                  </td>
                  <td className="whitespace-nowrap px-5 py-2.5 align-middle lg:px-6">
                    <SeverityBadge severity={row.severity} />
                  </td>
                  <td className="whitespace-nowrap px-5 py-2.5 align-middle lg:px-6">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="max-w-[220px] px-5 py-3 text-[12px] leading-snug text-iv-text/82 lg:px-6">
                    {row.destination}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-[12px] tabular-nums text-iv-muted lg:px-6">
                    {formatShortTime(row.time)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
