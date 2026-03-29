import { Clock, LayoutDashboard, MapPin, Play, Radio, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import { useIncidents } from "../context/IncidentContext";
import { getApiBase } from "../services/api";
import type { DashboardIncident } from "../types/incident";
import { formatTime, severityStyles, statusStyles } from "../styles/labels";
import { startPerson1LiveViewer, type LiveViewerHandle } from "../lib/person1WebRTC";

export function IncidentDetail({ incident }: { incident: DashboardIncident | null }) {
  const { latestFrames } = useIncidents();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [webRtcActive, setWebRtcActive] = useState(false);

  useEffect(() => {
    if (!incident?.cameraId) {
      setWebRtcActive(false);
      return;
    }
    let handle: LiveViewerHandle | undefined;
    let cancelled = false;
    setWebRtcActive(false);

    const tid = window.setTimeout(() => {
      const el = videoRef.current;
      if (!el || cancelled) return;
      void startPerson1LiveViewer(incident.cameraId!, el)
        .then((h) => {
          handle = h;
          if (!cancelled) setWebRtcActive(true);
        })
        .catch(() => {
          if (!cancelled) setWebRtcActive(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(tid);
      handle?.close();
      setWebRtcActive(false);
    };
  }, [incident?.cameraId]);

  if (!incident) {
    return (
      <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center text-muted-foreground">
            <LayoutDashboard className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm">Select an incident to view details</p>
          </div>
        </div>
      </div>
    );
  }

  const t = severityStyles[incident.severity];
  const n = statusStyles[incident.status];
  const cam = incident.cameraId ?? "IND-MC-04";
  const liveFrame = incident.cameraId ? latestFrames.get(incident.cameraId) : undefined;
  const clipSrc = incident.clipUrl ? `${getApiBase()}${incident.clipUrl}` : undefined;

  const live = webRtcActive || !!liveFrame;

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      <div className="p-4 border-b border-border">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-lg font-semibold text-foreground">{incident.type}</h2>
              <span className={cn("px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide", t.bg, t.text)}>
                {t.label}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{incident.id}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("px-2.5 py-1 rounded text-xs font-medium", n.bg, n.text)}>
              {n.label}
            </span>
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-secondary rounded">
              <span className="text-xs text-muted-foreground">Confidence:</span>
              <span className="text-xs font-semibold text-foreground">{incident.confidence}%</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4" />
            <span>{incident.locationDetail}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="h-4 w-4" />
            <span>{formatTime(incident.timestamp)}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="relative aspect-video bg-secondary rounded-lg overflow-hidden border border-border">
          <video
            ref={videoRef}
            className={cn(
              "absolute inset-0 w-full h-full object-cover",
              webRtcActive ? "z-[1]" : "z-0 opacity-0 pointer-events-none"
            )}
            muted
            playsInline
            autoPlay
          />
          {!webRtcActive && liveFrame ? (
            <img
              src={`data:image/jpeg;base64,${liveFrame}`}
              alt="Live camera feed"
              className="absolute inset-0 z-[1] w-full h-full object-cover"
            />
          ) : null}
          {!live ? (
            <div className="absolute inset-0 z-[2] flex items-center justify-center bg-secondary">
              <div className="text-center">
                <Video className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
                <p className="text-xs text-muted-foreground">Waiting for camera feed…</p>
                <p className="text-[10px] text-muted-foreground/70 mt-1">Camera {cam}</p>
              </div>
            </div>
          ) : null}
          <div className="absolute top-3 left-3 z-[3] flex items-center gap-2">
            <div
              className={cn(
                "flex items-center gap-1.5 px-2 py-1 backdrop-blur-sm rounded text-xs text-white",
                live ? "bg-black/60" : "bg-black/40"
              )}
            >
              <Radio className="h-3 w-3" />
              <span>{live ? "LIVE" : "OFFLINE"}</span>
              {live ? <span className="h-2 w-2 bg-severity-critical rounded-full animate-pulse" /> : null}
            </div>
          </div>
          <div className="absolute bottom-3 right-3 z-[3] text-[10px] font-mono text-white/70 bg-black/60 backdrop-blur-sm px-2 py-1 rounded">
            {new Date().toLocaleTimeString()}
          </div>
        </div>

        {clipSrc ? (
          <div className="relative rounded-lg overflow-hidden border border-severity-critical/30 bg-secondary">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-severity-critical/5">
              <Play className="h-3.5 w-3.5 text-severity-critical" />
              <span className="text-xs font-semibold text-severity-critical uppercase tracking-wider">
                Danger Clip — ~10 s before detection
              </span>
            </div>
            <video
              src={clipSrc}
              controls
              autoPlay
              loop
              muted
              playsInline
              className="w-full"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
