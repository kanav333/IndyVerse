import { DashboardHeader } from '@/components/dashboard/dashboard-header'
import { ActivityTable } from '@/components/dashboard/activity-table'
import { getAllActivityRows } from '@/lib/incidents'

const rows = getAllActivityRows()

export function AllActivityPage() {
  return (
    <div className="h-screen flex flex-col bg-background">
      <DashboardHeader />

      <main className="flex-1 flex flex-col min-h-0 p-4 gap-4">
        <div className="flex-shrink-0">
          <h1 className="text-xl font-semibold text-foreground tracking-tight">
            All activity
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Full incident log — queue and recent history (newest first).
          </p>
        </div>

        <div className="flex-1 min-h-0 bg-card rounded-xl border border-border overflow-hidden flex flex-col">
          <ActivityTable incidents={rows} className="flex-1 min-h-0" />
        </div>
      </main>
    </div>
  )
}
