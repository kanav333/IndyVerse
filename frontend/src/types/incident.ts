/** Mirrors backend `IncidentCard` (backend/src/types/index.ts) */
export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export type IncidentStatus =
  | "awaiting_review"
  | "confirmed"
  | "false_positive"
  | "escalated"
  | "closed"
  | "monitoring";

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
  destination_reason?: string;
  event_type?: string;
  occurrence_count?: number;
  clip_url?: string;
  created_at?: string;
  updated_at?: string;
  /** AI-generated plain-English reason why this was flagged */
  reason?: string;
  /** Motion intensity 0–1 from ML fusion engine */
  motion_score?: number;
  /** Multi-agency responder recommendation */
  primary_responder?: string;
  secondary_responder?: string;
  recommendation_reason?: string;
}

export type UiSeverity = "critical" | "high" | "medium" | "low";

export type UiStatus = "active" | "responding" | "resolved" | "false-positive" | "escalated" | "monitoring";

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
  /** AI-generated plain-English explanation of why this was flagged */
  reason: string;
  evidence: string[];
  timeline: { time: Date; event: string }[];
  recommendedResponders: string[];
  recommendedDestination: string;
  backupDestination: string;
  etaMinutes: number;
  destinationReason: string;
  voiceAlertUrl: string;
  clipUrl?: string;
  cameraId?: string;
  /** Motion intensity 0–1 from ML fusion engine */
  motionScore?: number;
  /** Multi-agency responder recommendation */
  primaryResponder: string;
  secondaryResponder: string;
  recommendationReason: string;
}
