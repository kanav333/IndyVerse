import { useEffect, useMemo, useState } from 'react'
import { DashboardLayout } from '../components/dashboard/DashboardLayout'
import { AppHeader } from '../components/dashboard/AppHeader'
import { ActiveIncidentsPanel } from '../components/dashboard/ActiveIncidentsPanel'
import { IncidentWorkspacePanel } from '../components/dashboard/IncidentWorkspacePanel'
import { RecommendedResponsePanel } from '../components/dashboard/RecommendedResponsePanel'
import { RecentActivityTable } from '../components/dashboard/RecentActivityTable'
import { mockIncidents, countIncidentsToday } from '../data/mockIncidents'
import { mockActivity } from '../data/mockActivity'
import {
  mockOperator,
  mockCamerasActive,
  mockSystemHealth,
} from '../data/mockIncidents'
import { formatClock } from '../lib/format'

export function DashboardPage() {
  const [now, setNow] = useState(() => new Date())
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    mockIncidents[0]?.id ?? null,
  )

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  const clock = useMemo(() => formatClock(now), [now])

  const selected = useMemo(
    () => mockIncidents.find((i) => i.id === selectedId) ?? null,
    [selectedId],
  )

  const { active, totalToday } = countIncidentsToday(mockIncidents)

  return (
    <DashboardLayout
      header={
        <AppHeader
          clock={clock}
          systemHealth={mockSystemHealth}
          camerasActive={mockCamerasActive}
          operator={mockOperator}
        />
      }
      left={
        <ActiveIncidentsPanel
          incidents={mockIncidents}
          selectedId={selectedId}
          onSelect={setSelectedId}
          activeCount={active}
          totalToday={totalToday}
        />
      }
      center={<IncidentWorkspacePanel incident={selected} />}
      right={<RecommendedResponsePanel incident={selected} />}
      bottom={
        <RecentActivityTable
          entries={mockActivity}
          onRowClick={(id) => setSelectedId(id)}
        />
      }
    />
  )
}
