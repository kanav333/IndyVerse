import { useEffect, useMemo, useState } from "react";
import { Header } from "../components/Header";
import { IncidentQueue } from "../components/IncidentQueue";
import { IncidentDetail } from "../components/IncidentDetail";
import { RecommendedResponse } from "../components/RecommendedResponse";
import { useIncidents } from "../context/IncidentContext";

export function DashboardPage() {
  const { incidents, loading, error, refresh } = useIncidents();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = useMemo(
    () => incidents.find((i) => i.id === selectedId) ?? null,
    [incidents, selectedId]
  );

  useEffect(() => {
    if (incidents.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !incidents.some((i) => i.id === selectedId)) {
      setSelectedId(incidents[0].id);
    }
  }, [incidents, selectedId]);

  return (
    <div className="h-screen flex flex-col bg-background">
      <Header />
      {error && (
        <div className="px-4 py-2 bg-destructive/10 text-destructive text-sm border-b border-border">
          {error} — showing last successful data if any.{" "}
          <button type="button" className="underline" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      )}
      <main className="flex-1 p-4 min-h-0 overflow-hidden">
        {loading && incidents.length === 0 ? (
          <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
            Loading incidents…
          </div>
        ) : (
          <div className="h-full grid grid-cols-[320px_1fr_340px] gap-4 min-h-0">
            <IncidentQueue
              incidents={incidents}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onRefresh={() => void refresh()}
            />
            <IncidentDetail incident={selected} />
            <RecommendedResponse incident={selected} />
          </div>
        )}
      </main>
    </div>
  );
}
