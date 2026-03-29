import { useRef, useState } from "react";
import { Ambulance, AlertTriangle, Building2, Check, ExternalLink, Play, Shield, ShieldAlert, Sparkles, Volume2, X, XCircle } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import type { DashboardIncident } from "../types/incident";
import { patchIncidentStatus } from "../services/api";
import { useIncidents } from "../context/IncidentContext";
import { resolveMediaUrl } from "../lib/voiceUrl";
import { severityStyles } from "../styles/labels";

/** Hide "Why flagged" when it duplicates or is fully contained in the scene summary. */
function reasonAddsDetail(summary: string, reason: string): boolean {
  const a = summary.trim().toLowerCase();
  const b = reason.trim().toLowerCase();
  if (!b) return false;
  if (a === b) return false;
  if (a.length >= b.length && a.includes(b)) return false;
  if (b.length >= a.length && b.includes(a)) return false;
  return true;
}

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
  const canReview =
    incident.backendStatus === "awaiting_review" ||
    incident.backendStatus === "confirmed";
  const canEscalate =
    incident.backendStatus === "awaiting_review" ||
    incident.backendStatus === "confirmed";
  const voice = resolveMediaUrl(incident.voiceAlertUrl);
  const sev = severityStyles[incident.severity];

  async function act(
    status: "confirmed" | "false_positive" | "escalated" | "closed"
  ) {
    console.log(`[review] button clicked: ${status} for incident ${incidentId}`);
    setErr(null);
    setPending(true);
    try {
      await patchIncidentStatus(incidentId, status);
      console.log(`[review] frontend state updated: ${incidentId} → ${status}`);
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

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">

        {/* ── AI scene understanding (same data as before; lives in this panel) ── */}
        <div className="p-3 bg-blue-950/20 rounded-lg border border-blue-500/30">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="h-3.5 w-3.5 text-blue-400 shrink-0" />
            <h3 className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
              AI Scene Analysis
            </h3>
          </div>
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
            {incident.summary}
          </p>
          {incident.reason && reasonAddsDetail(incident.summary, incident.reason) ? (
            <div className="mt-3 pt-3 border-t border-blue-500/25">
              <h4 className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider mb-1.5">
                Why AI Flagged This
              </h4>
              <p className="text-xs text-foreground/95 leading-relaxed">{incident.reason}</p>
            </div>
          ) : null}
          {incident.motionScore !== undefined ? (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground shrink-0">Motion intensity</span>
              <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden min-w-0">
                <div
                  className={cn(
                    "h-full rounded-full",
                    incident.motionScore >= 0.7 ? "bg-severity-critical" :
                    incident.motionScore >= 0.4 ? "bg-severity-medium" : "bg-severity-low"
                  )}
                  style={{ width: `${Math.round(incident.motionScore * 100)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                {Math.round(incident.motionScore * 100)}%
              </span>
            </div>
          ) : null}
        </div>

        <div>
          <h3 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Evidence Detected
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {incident.evidence.map((e, i) => (
              <span
                key={i}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-medium border",
                  sev.bg,
                  sev.text,
                  sev.border
                )}
              >
                {e}
              </span>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Timeline
          </h3>
          <div className="space-y-2">
            {incident.timeline.map((row, idx) => (
              <div key={idx} className="flex gap-2">
                <div className="flex flex-col items-center pt-1">
                  <div
                    className={cn(
                      "h-2 w-2 rounded-full shrink-0",
                      idx === 0 ? "bg-severity-critical" : "bg-muted-foreground/50"
                    )}
                  />
                  {idx < incident.timeline.length - 1 ? (
                    <div className="w-px flex-1 min-h-[6px] bg-border mt-0.5" />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0 pb-1">
                  <p className="text-xs text-foreground leading-snug">{row.event}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                    {row.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Multi-agency recommendation ─────────────────────── */}
        {incident.primaryResponder ? (
          <div className="p-3 bg-red-950/20 rounded-lg border border-red-500/30">
            <div className="flex items-center gap-2 mb-3">
              <ShieldAlert className="h-4 w-4 text-red-400" />
              <h3 className="text-xs font-semibold text-red-400 uppercase tracking-wider">
                Dispatch Recommendation
              </h3>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-2.5 bg-card rounded border border-red-500/20">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-red-400 uppercase tracking-widest w-16">PRIMARY</span>
                  <span className="text-sm font-semibold text-foreground">{incident.primaryResponder}</span>
                </div>
                <span className={cn(
                  "text-xs font-medium px-2 py-0.5 rounded",
                  incident.primaryResponder === "Monitor"
                    ? "bg-muted text-muted-foreground"
                    : "bg-red-500/20 text-red-400"
                )}>
                  {incident.primaryResponder === "Monitor" ? "Monitoring" : "Dispatch"}
                </span>
              </div>
              {incident.secondaryResponder ? (
                <div className="flex items-center justify-between p-2.5 bg-card rounded border border-border">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest w-16">SECONDARY</span>
                    <span className="text-sm font-medium text-foreground">{incident.secondaryResponder}</span>
                  </div>
                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-secondary text-muted-foreground">
                    Standby
                  </span>
                </div>
              ) : null}
            </div>
            {incident.recommendationReason ? (
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                {incident.recommendationReason}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* ── Responders (legacy flat list) ────────────────────── */}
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
              Recommended Destination
            </h3>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between p-2.5 bg-card rounded border border-primary/20">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-bold text-primary uppercase tracking-widest shrink-0">PRIMARY</span>
                <span className="text-sm font-medium text-foreground truncate">
                  {incident.recommendedDestination}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {incident.etaMinutes > 0 && (
                  <span className="text-xs font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                    ~{incident.etaMinutes} min
                  </span>
                )}
                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            </div>

            {incident.backupDestination && incident.backupDestination !== incident.recommendedDestination && (
              <div className="flex items-center justify-between p-2.5 bg-card rounded border border-border">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest shrink-0">BACKUP</span>
                  <span className="text-sm text-muted-foreground truncate">
                    {incident.backupDestination}
                  </span>
                </div>
              </div>
            )}
          </div>

          {incident.destinationReason && (
            <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
              {incident.destinationReason}
            </p>
          )}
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
        {/* Primary action row */}
        <Button
          className="w-full bg-success hover:bg-success/90 text-white"
          size="lg"
          disabled={!canReview || pending}
          onClick={() => void act("confirmed")}
        >
          <Check className="h-4 w-4 mr-2" />
          Confirm Incident
        </Button>

        {/* Escalate — full-width orange/amber prominent button */}
        <Button
          className={cn(
            "w-full border font-semibold",
            "border-severity-critical/60 text-severity-critical",
            "hover:bg-severity-critical/10",
            "disabled:opacity-50"
          )}
          variant="outline"
          disabled={!canEscalate || pending}
          onClick={() => void act("escalated")}
        >
          <AlertTriangle className="h-4 w-4 mr-2" />
          Escalate
        </Button>

        {/* Secondary action row */}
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

        {(!canReview && !canEscalate) && (
          <p className="text-[10px] text-muted-foreground text-center">
            Incident is {incident.backendStatus.replace(/_/g, " ")} — no further review actions.
          </p>
        )}
      </div>
    </div>
  );
}
