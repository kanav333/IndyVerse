"use client"

import { cn } from "@/lib/utils"
import type { Severity, IncidentStatus } from "@/lib/incidents"
import { severityConfig, statusConfig, formatTimeAgo } from "./incident-card"
import { History, ChevronRight } from "lucide-react"

interface RecentIncident {
  id: string
  type: string
  severity: Severity
  status: IncidentStatus
  destination: string
  timestamp: Date
}

interface IncidentHistoryProps {
  incidents: RecentIncident[]
}

export function IncidentHistory({ incidents }: IncidentHistoryProps) {
  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-semibold text-foreground">Recent Activity</h2>
        </div>
        <button className="flex items-center gap-1 text-xs text-primary hover:underline">
          <span>View All</span>
          <ChevronRight className="h-3 w-3" />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-secondary/30">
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
                  className="hover:bg-accent/30 transition-colors cursor-pointer"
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
                        "px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide",
                        severity.bg,
                        severity.text
                      )}
                    >
                      {severity.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-medium",
                        status.bg,
                        status.text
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
    </div>
  )
}
