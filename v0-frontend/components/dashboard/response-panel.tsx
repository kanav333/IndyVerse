"use client"

import { cn } from "@/lib/utils"
import type { Incident } from "@/lib/incidents"
import { Button } from "@/components/ui/button"
import {
  Ambulance,
  Building2,
  Clock,
  CheckCircle2,
  XCircle,
  Archive,
  Volume2,
  Play,
  Shield,
  ChevronRight,
} from "lucide-react"

interface ResponsePanelProps {
  incident: Incident | null
}

export function ResponsePanel({ incident }: ResponsePanelProps) {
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
    )
  }

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border">
        <h2 className="font-semibold text-foreground">Recommended Response</h2>
        <p className="text-xs text-muted-foreground mt-1">AI-generated recommendations</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Responders */}
        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <div className="flex items-center gap-2 mb-3">
            <Ambulance className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Responders
            </h3>
          </div>
          <div className="space-y-2">
            {incident.recommendedResponders.map((responder, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-2 bg-card rounded border border-border"
              >
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">{responder}</span>
                </div>
                <span className="text-xs text-success font-medium">Available</span>
              </div>
            ))}
          </div>
        </div>

        {/* Destination */}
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
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </div>
          {incident.etaMinutes > 0 && (
            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>ETA: {incident.etaMinutes} minutes</span>
            </div>
          )}
        </div>

        {/* Rationale */}
        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Rationale
          </h3>
          <p className="text-sm text-foreground leading-relaxed">{incident.rationale}</p>
        </div>

        {/* Voice Alert */}
        <div className="p-3 bg-secondary/50 rounded-lg border border-border">
          <div className="flex items-center gap-2 mb-3">
            <Volume2 className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Voice Alert
            </h3>
          </div>
          <button className="w-full flex items-center justify-center gap-2 p-2.5 bg-card rounded border border-border hover:bg-accent transition-colors">
            <Play className="h-4 w-4 text-foreground" />
            <span className="text-sm text-foreground">Play Alert Audio</span>
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="p-4 border-t border-border space-y-2">
        <Button className="w-full bg-success hover:bg-success/90 text-white" size="lg">
          <CheckCircle2 className="h-4 w-4 mr-2" />
          Confirm Incident
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="border-severity-medium/50 text-severity-medium hover:bg-severity-medium/10">
            <XCircle className="h-4 w-4 mr-2" />
            False Positive
          </Button>
          <Button variant="outline" className="border-muted-foreground/30 text-muted-foreground hover:bg-muted">
            <Archive className="h-4 w-4 mr-2" />
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
