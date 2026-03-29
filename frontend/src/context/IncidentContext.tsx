import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  /** Latest camera frame base64 per camera_id (live feed) */
  latestFrames: Map<string, string>;
  clearSession: () => Promise<void>;
};

const IncidentContext = createContext<IncidentContextValue | null>(null);

function mergeById(prev: IncidentCard[], incoming: IncidentCard): IncidentCard[] {
  const idx = prev.findIndex((c) => c.incident_id === incoming.incident_id);
  if (idx === -1) return [incoming, ...prev];
  const next = [...prev];
  next[idx] = incoming;
  return next;
}

/** Severities that warrant auto-playing the spoken alert when voice URL arrives. */
const AUTO_PLAY_SEVERITIES = new Set(["high", "critical"]);

/**
 * Plays an MP3 from a URL. Returns quietly if the browser blocks autoplay.
 * The incident card and play button still work regardless.
 */
function tryAutoPlayUrl(url: string, label: string) {
  console.log(`[voice] auto-play triggered: ${label} → ${url}`);
  const audio = new Audio(url);
  audio.play().catch((err: unknown) => {
    console.warn(`[voice] auto-play blocked by browser for ${label}:`, err);
  });
}

/**
 * Plays audio from a base64-encoded MP3 string.
 * Used for ephemeral status-change alerts that are not saved to disk.
 */
function playBase64Audio(base64: string, label: string) {
  console.log(`[voice] playing base64 status alert: ${label}`);
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: "audio/mpeg" });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.play().catch((err: unknown) => {
      console.warn(`[voice] base64 audio play blocked for ${label}:`, err);
    });
    audio.addEventListener("ended", () => URL.revokeObjectURL(url));
  } catch (err) {
    console.warn(`[voice] failed to decode base64 audio for ${label}:`, err);
  }
}

export function IncidentProvider({ children }: { children: ReactNode }) {
  const [rawIncidents, setRawIncidents] = useState<IncidentCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [latestFrames, setLatestFrames] = useState<Map<string, string>>(new Map());

  // Tracks incident IDs whose voice alert has already been auto-played this session.
  // Pre-populated on initial load so we don't replay existing incidents.
  const autoPlayedIds = useRef<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchIncidents();
      // Mark all already-existing voice URLs as played so they don't auto-play on load.
      for (const card of list) {
        if (card.voice_alert_url) autoPlayedIds.current.add(card.incident_id);
      }
      setRawIncidents(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  }, []);

  const clearSession = useCallback(async () => {
    try {
      const base = getApiBase();
      const url = base === "" ? "/api/session" : `${base}/api/session`;
      const response = await fetch(url, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(`Failed to clear session: ${response.statusText}`);
      }
      // Clear local state immediately
      setRawIncidents([]);
      setLatestFrames(new Map());
      autoPlayedIds.current.clear();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to clear session");
      throw e;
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
      const list = payload as IncidentCard[];
      // Same as refresh: mark existing voice URLs as already-played.
      for (const card of list) {
        if (card.voice_alert_url) autoPlayedIds.current.add(card.incident_id);
      }
      setRawIncidents(list);
    });

    socket.on("incident:created", (card: unknown) => {
      if (!card || typeof card !== "object" || !("incident_id" in card)) return;
      setRawIncidents((prev) => mergeById(prev, card as IncidentCard));
      // New incident: if it already has a voice URL and qualifies, auto-play immediately.
      const c = card as IncidentCard;
      if (
        c.voice_alert_url &&
        AUTO_PLAY_SEVERITIES.has(c.severity) &&
        !autoPlayedIds.current.has(c.incident_id)
      ) {
        autoPlayedIds.current.add(c.incident_id);
        tryAutoPlayUrl(c.voice_alert_url, `incident:created ${c.incident_id}`);
      }
    });

    socket.on("incident:updated", (card: unknown) => {
      if (!card || typeof card !== "object" || !("incident_id" in card)) return;
      setRawIncidents((prev) => mergeById(prev, card as IncidentCard));
      // Voice is attached asynchronously — auto-play when it first appears on a qualifying incident.
      const c = card as IncidentCard;
      if (
        c.voice_alert_url &&
        AUTO_PLAY_SEVERITIES.has(c.severity) &&
        !autoPlayedIds.current.has(c.incident_id)
      ) {
        autoPlayedIds.current.add(c.incident_id);
        console.log(`[voice] voice URL ready for ${c.incident_id}, auto-playing`);
        tryAutoPlayUrl(c.voice_alert_url, `incident:updated ${c.incident_id}`);
      }
    });

    // Ephemeral status-change alert: backend sends base64 MP3 directly (not saved to disk).
    socket.on("voice:status_alert", (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const { incident_id, status, audio_base64 } = payload as {
        incident_id?: string;
        status?: string;
        audio_base64?: string;
      };
      if (typeof audio_base64 !== "string" || !audio_base64) return;
      console.log(`[voice] status alert received: incident=${incident_id} status=${status}`);
      playBase64Audio(audio_base64, `status:${status} incident:${incident_id}`);
    });

    socket.on("camera:frame", (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const { camera_id, image_base64 } = payload as { camera_id?: string; image_base64?: string };
      if (typeof camera_id !== "string" || typeof image_base64 !== "string") return;
      setLatestFrames((prev) => {
        const next = new Map(prev);
        next.set(camera_id, image_base64);
        return next;
      });
    });

    socket.on("session:cleared", () => {
      console.log("[session] cleared from backend");
      setRawIncidents([]);
      setLatestFrames(new Map());
      autoPlayedIds.current.clear();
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
      latestFrames,
      clearSession,
    }),
    [incidents, rawIncidents, loading, error, socketConnected, refresh, latestFrames, clearSession]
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