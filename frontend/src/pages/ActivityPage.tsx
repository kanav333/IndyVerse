import { useMemo } from "react";
import { Header } from "../components/Header";
import { ActivityTable, type ActivityRow } from "../components/ActivityTable";
import { useIncidents } from "../context/IncidentContext";

export function ActivityPage() {
  const { incidents, loading, error, refresh } = useIncidents();

  const rows: ActivityRow[] = useMemo(() => {
    const list = [...incidents].sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );
    return list.map((i) => ({
      id: i.id,
      type: i.type,
      severity: i.severity,
      status: i.status,
      destination: i.recommendedDestination,
      timestamp: i.timestamp,
    }));
  }, [incidents]);

  return (
    <div className="h-screen flex flex-col bg-background">
      <Header />
      {error && (
        <div className="px-4 py-2 bg-destructive/10 text-destructive text-sm border-b border-border">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      )}
      <main className="flex-1 p-4 min-h-0 flex flex-col gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground tracking-tight">All activity</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Full incident log — queue and recent history (newest first).
          </p>
        </div>
        <div className="flex-1 min-h-0 bg-card rounded-xl border border-border overflow-hidden flex flex-col">
          {loading && rows.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
              Loading…
            </div>
          ) : (
            <ActivityTable rows={rows} className="flex-1" />
          )}
        </div>
      </main>
    </div>
  );
}
