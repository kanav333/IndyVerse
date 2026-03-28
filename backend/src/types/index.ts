/** Shared team contract — Detection Event (CLAUDE.md §15) */
export type DetectionEventType =
  | "possible_fall"
  | "person_down"
  | "medical_collapse"
  | "possible_altercation"
  | "distress_audio_only";

export interface DetectionLocation {
  lat: number;
  lng: number;
}

export interface DetectionEvent {
  camera_id: string;
  timestamp: string;
  location: DetectionLocation;
  event_type: DetectionEventType;
  confidence: number;
  audio_distress: boolean;
  motionless_duration: number;
}

/** Incident types (CLAUDE.md §9) */
export type IncidentType =
  | "possible_fall"
  | "person_down"
  | "medical_collapse"
  | "possible_altercation"
  | "distress_audio_only";

export type IncidentSeverity = "low" | "medium" | "high";

export type IncidentStatus =
  | "awaiting_review"
  | "confirmed"
  | "false_positive"
  | "closed";

export type ResponderTag = "EMS" | "Police" | "Fire" | "Monitor only";

/** Team incident card contract */
export interface IncidentCard {
  incident_id: string;
  type: IncidentType;
  summary: string;
  severity: IncidentSeverity;
  confidence: number;
  status: IncidentStatus;
  recommended_responders: ResponderTag[];
  recommended_destination: string;
  eta_minutes: number;
  voice_alert_url: string;
  source: "rules" | "gemini" | string;
  /** Extended for dashboard map / traceability */
  camera_id?: string;
  location?: DetectionLocation;
  backup_destination?: string;
  hospital_reason?: string;
  event_type?: DetectionEventType;
  created_at?: string;
  updated_at?: string;
}

export interface PatchIncidentStatusBody {
  status: IncidentStatus;
}
