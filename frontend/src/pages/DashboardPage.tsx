import { useState } from 'react'
import { DashboardHeader } from '@/components/dashboard/dashboard-header'
import { ActiveIncidents } from '@/components/dashboard/active-incidents'
import { IncidentDetail } from '@/components/dashboard/incident-detail'
import { ResponsePanel } from '@/components/dashboard/response-panel'
import { mockIncidents } from '@/lib/incidents'

export function DashboardPage() {
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    mockIncidents[0]?.id ?? null
  )

  const selectedIncident = mockIncidents.find((i) => i.id === selectedIncidentId) ?? null

  return (
    <div className="h-screen flex flex-col bg-background">
      <DashboardHeader />

      <main className="flex-1 p-4 min-h-0 overflow-hidden">
        <div className="h-full grid grid-cols-[320px_1fr_340px] gap-4 min-h-0">
          <ActiveIncidents
            incidents={mockIncidents}
            selectedId={selectedIncidentId}
            onSelect={setSelectedIncidentId}
          />

          <IncidentDetail incident={selectedIncident} />

          <ResponsePanel incident={selectedIncident} />
        </div>
      </main>
    </div>
  )
}
