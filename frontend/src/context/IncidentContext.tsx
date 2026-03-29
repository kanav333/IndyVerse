import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { io, type Socket } from "socket.io-client";
import type { IncidentCard } from "../types/incident";
import { mapIncidentList } from "../lib/mapIncident";
import type { DashboardIncident } from "../types/incident";
import { fetchIncidents, getApiBase } from "../services/api";

type IncidentContextValue = {
  incidents: DashboardIncident[];
  rawIncidents: IncidentCard[];
  loading: boolean;
  error: string | null;
  socketConnected: boolean;
  refresh: () => Promise<void>;
};

const IncidentContext = createContext<IncidentContextValue | null>(null);

function mergeById(prev: IncidentCard[], incoming: IncidentCard): IncidentCard[] {
  const idx = prev.findIndex((c) => c.incident_id === incoming.incident_id);
  if (idx === -1) return [incoming, ...prev];
  const next = [...prev];
  next[idx] = incoming;
  return next;
}

export function IncidentProvider({ children }: { children: ReactNode }) {
  const [rawIncidents, setRawIncidents] = useState<IncidentCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchIncidents();
      setRawIncidents(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const base = getApiBase();
    const url = base === "" ? undefined : base;
    const socket: Socket = io(url, {
      path: "/socket.io/",
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));

    socket.on("incident:list", (payload: unknown) => {
      if (!Array.isArray(payload)) return;
      setRawIncidents(payload as IncidentCard[]);
    });

    socket.on("incident:created", (card: unknown) => {
      if (!card || typeof card !== "object" || !("incident_id" in card)) return;
      setRawIncidents((prev) => mergeById(prev, card as IncidentCard));
    });

    socket.on("incident:updated", (card: unknown) => {
      if (!card || typeof card !== "object" || !("incident_id" in card)) return;
      setRawIncidents((prev) => mergeById(prev, card as IncidentCard));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const incidents = useMemo(
    () => mapIncidentList(rawIncidents),
    [rawIncidents]
  );

  const value = useMemo(
    (): IncidentContextValue => ({
      incidents,
      rawIncidents,
      loading,
      error,
      socketConnected,
      refresh,
    }),
    [incidents, rawIncidents, loading, error, socketConnected, refresh]
  );

  return (
    <IncidentContext.Provider value={value}>{children}</IncidentContext.Provider>
  );
}

export function useIncidents() {
  const ctx = useContext(IncidentContext);
  if (!ctx) throw new Error("useIncidents must be used within IncidentProvider");
  return ctx;
}

/** After PATCH, optimistically merge one card without waiting for socket */