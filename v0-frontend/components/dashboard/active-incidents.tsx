"use client"

import { IncidentCard } from "./incident-card"
import type { Incident } from "@/lib/incidents"
import { Radio, Filter } from "lucide-react"

interface ActiveIncidentsProps {
  incidents: Incident[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function ActiveIncidents({ incidents, selectedId, onSelect }: ActiveIncidentsProps) {
  const activeCount = incidents.filter((i) => i.status === "active" || i.status === "responding").length

  return (
    <div className="flex flex-col h-full bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Radio className="h-5 w-5 text-severity-critical" />
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-severity-critical rounded-full animate-pulse" />
            </div>
            <h2 className="font-semibold text-foreground">Active Incidents</h2>
          </div>
          <button className="p-1.5 rounded-md hover:bg-accent transition-colors">
            <Filter className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="px-2 py-1 bg-severity-critical/20 text-severity-critical rounded font-medium">
            {activeCount} Active
          </span>
          <span className="text-muted-foreground">
            {incidents.length} Total Today
          </span>
        </div>
      </div>

      {/* Scrollable list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {incidents.map((incident) => (
          <IncidentCard
            key={incident.id}
            incident={incident}
            isSelected={selectedId === incident.id}
            onClick={() => onSelect(incident.id)}
          />
        ))}
      </div>
    </div>
  )
}
