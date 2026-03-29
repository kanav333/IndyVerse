import { useRef, useState } from "react";
import { Ambulance, Building2, Check, ExternalLink, Play, Shield, Volume2, X, XCircle } from "lucide-react";
import { Button } from "./ui/button";
import type { DashboardIncident } from "../types/incident";
import { patchIncidentStatus } from "../services/api";
import { useIncidents } from "../context/IncidentContext";
import { resolveMediaUrl } from "../lib/voiceUrl";

export function RecommendedResponse({ incident }: { incident: DashboardIncident | null }) {
  const { refresh } = useIncidents();
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (!incident) {
    return (
      <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
        <div className="p-4 border-b border-border">
          <h2 className="font-semibold text-foreground">Recommended Response</h2>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Select an incident</p>
        </div>
      </div>
    );
  }

  const incidentId = incident.id;
  const canReview = incident.backendStatus === "awaiting_review";
  const voice = resolveMediaUrl(incident.voiceAlertUrl);

  async function act(
    status: "confirmed" | "false_positive" | "closed"
  ) {
    setErr(null);
    setPending(true);
    try {
      await patchIncidentStatus(incidentId, status);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed");
    } finally {
      setPending(false);
    }
  }

  function playVoice() {
    if (!voice) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(voice);
    } else {
      audioRef.current.src = voice;
    }
    void audioRef.current.play().catch(() => setErr("Could not play audio"));
  }

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      <div className="p-4 border-b border-border">
        <h2 className="font-semibold text-foreground">Recommended Response</h2>
        <p className="text-xs text-muted-foreground mt-1">AI-generated recommendations</p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <div className="flex items-center gap-2 mb-3">
            <Ambulance className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Responders
            </h3>
          </div>
          <div className="space-y-2">
            {incident.recommendedResponders.map((r, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-2 bg-card rounded border border-border"
              >
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">{r}</span>
                </div>
                <span className="text-xs text-success font-medium">Available</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <div className="flex items-center gap-2 mb-3">
            <Building2 className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Destination
            </h3>
          </div>
          <div className="flex items-center justify-between p-2 bg-card rounded border border-border">
            <span className="text-sm font-medium text-foreground">
              {incident.recommendedDestination}
            </span>
            <ExternalLink className="h-4 w-4 text-muted-foreground" />
          </div>
          {incident.etaMinutes > 0 && (
            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
              <span>ETA: {incident.etaMinutes} minutes</span>
            </div>
          )}
        </div>

        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Rationale
          </h3>
          <p className="text-sm text-foreground leading-relaxed">{incident.rationale}</p>
        </div>

        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <div className="flex items-center gap-2 mb-3">
            <Volume2 className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Voice Alert
            </h3>
          </div>
          <button
            type="button"
            disabled={!voice}
            onClick={playVoice}
            className="w-full flex items-center justify-center gap-2 p-2.5 bg-card rounded border border-border hover:bg-accent transition-colors disabled:opacity-50"
          >
            <Play className="h-4 w-4 text-foreground" />
            <span className="text-sm text-foreground">Play Alert Audio</span>
          </button>
          {!voice && (
            <p className="text-[10px] text-muted-foreground mt-2">
              No voice clip yet (configure ElevenLabs on the backend for auto-generated alerts).
            </p>
          )}
        </div>
      </div>

      {err && (
        <div className="px-4 pb-2">
          <p className="text-xs text-destructive">{err}</p>
        </div>
      )}

      <div className="p-4 border-t border-border space-y-2">
        <Button
          className="w-full bg-success hover:bg-success/90 text-white"
          size="lg"
          disabled={!canReview || pending}
          onClick={() => void act("confirmed")}
        >
          <Check className="h-4 w-4 mr-2" />
          Confirm Incident
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="border-severity-medium/50 text-severity-medium hover:bg-severity-medium/10"
            disabled={!canReview || pending}
            onClick={() => void act("false_positive")}
          >
            <XCircle className="h-4 w-4 mr-2" />
            False Positive
          </Button>
          <Button
            variant="outline"
            className="border-muted-foreground/30 text-muted-foreground hover:bg-muted"
            disabled={!canReview || pending}
            onClick={() => void act("closed")}
          >
            <X className="h-4 w-4 mr-2" />
            Close
          </Button>
        </div>
        {!canReview && (
          <p className="text-[10px] text-muted-foreground text-center">
            Review actions are available while status is Awaiting Review.
          </p>
        )}
      </div>
    </div>
  );
}
