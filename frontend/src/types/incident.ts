/** Mirrors backend `IncidentCard` (backend/src/types/index.ts) */
export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export type IncidentStatus =
  | "awaiting_review"
  | "confirmed"
  | "false_positive"
  | "closed";

export interface IncidentLocation {
  lat: number;
  lng: number;
}

export interface IncidentCard {
  incident_id: string;
  type: string;
  summary: string;
  severity: IncidentSeverity;
  confidence: number;
  status: IncidentStatus;
  recommended_responders: string[];
  recommended_destination: string;
  eta_minutes: number;
  voice_alert_url: string;
  source: string;
  camera_id?: string;
  timestamp?: string;
  location?: IncidentLocation;
  backup_destination?: string;
  hospital_reason?: string;
  event_type?: string;
  occurrence_count?: number;
  created_at?: string;
  updated_at?: string;
}

export type UiSeverity = "critical" | "high" | "medium" | "low";

export type UiStatus = "active" | "responding" | "resolved" | "false-positive";

export interface DashboardIncident {
  id: string;
  backendStatus: IncidentStatus;
  type: string;
  severity: UiSeverity;
  confidence: number;
  timestamp: Date;
  status: UiStatus;
  location: string;
  locationDetail: string;
  summary: string;
  evidence: string[];
  timeline: { time: Date; event: string }[];
  recommendedResponders: string[];
  recommendedDestination: string;
  etaMinutes: number;
  rationale: string;
  voiceAlertUrl: string;
  cameraId?: string;
}
