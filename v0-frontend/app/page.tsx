"use client"

import { useState } from "react"
import { DashboardHeader } from "@/components/dashboard/dashboard-header"
import { ActiveIncidents } from "@/components/dashboard/active-incidents"
import { IncidentDetail } from "@/components/dashboard/incident-detail"
import { ResponsePanel } from "@/components/dashboard/response-panel"
import { IncidentHistory } from "@/components/dashboard/incident-history"
import { mockIncidents, recentActivity } from "@/lib/incidents"

export default function DashboardPage() {
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    mockIncidents[0]?.id ?? null
  )

  const selectedIncident = mockIncidents.find((i) => i.id === selectedIncidentId) ?? null

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <DashboardHeader />

      {/* Main Content */}
      <main className="flex-1 p-4 overflow-hidden">
        <div className="h-full flex flex-col gap-4">
          {/* Top Section: 3-Column Layout */}
          <div className="flex-1 grid grid-cols-[320px_1fr_340px] gap-4 min-h-0">
            {/* Left: Active Incidents */}
            <ActiveIncidents
              incidents={mockIncidents}
              selectedId={selectedIncidentId}
              onSelect={setSelectedIncidentId}
            />

            {/* Center: Incident Detail */}
            <IncidentDetail incident={selectedIncident} />

            {/* Right: Recommended Response */}
            <ResponsePanel incident={selectedIncident} />
          </div>

          {/* Bottom: Incident History */}
          <div className="h-[220px] flex-shrink-0">
            <IncidentHistory incidents={recentActivity} />
          </div>
        </div>
      </main>
    </div>
  )
}
