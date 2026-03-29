"use client"

import { cn } from '@/lib/utils'
import type { ActivityRow } from '@/lib/incidents'
import { severityConfig, statusConfig, formatTimeAgo } from './incident-card'

interface ActivityTableProps {
  incidents: ActivityRow[]
  className?: string
}

export function ActivityTable({ incidents, className }: ActivityTableProps) {
  return (
    <div className={cn('overflow-auto', className)}>
      <table className="w-full min-w-[800px]">
        <thead>
          <tr className="border-b border-border bg-secondary/30 sticky top-0 z-10">
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              ID
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Type
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Severity
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Status
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Destination
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Time
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {incidents.map((incident) => {
            const severity = severityConfig[incident.severity]
            const status = statusConfig[incident.status]
            return (
              <tr
                key={incident.id}
                className="hover:bg-accent/30 transition-colors"
              >
                <td className="px-4 py-3 text-sm font-mono text-foreground">
                  {incident.id}
                </td>
                <td className="px-4 py-3 text-sm text-foreground">
                  {incident.type}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide',
                      severity.bg,
                      severity.text,
                    )}
                  >
                    {severity.label}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded text-[10px] font-medium',
                      status.bg,
                      status.text,
                    )}
                  >
                    {status.label}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">
                  {incident.destination}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">
                  {formatTimeAgo(incident.timestamp)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
