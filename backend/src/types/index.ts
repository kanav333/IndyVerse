/** Shared team contract — Detection Event (CLAUDE.md §15) + Person 1 ML strings */
export type DetectionEventType =
  | "possible_fall"
  | "person_down"
  | "medical_collapse"
  | "possible_altercation"
  | "distress_audio_only"
  | "collapse_with_bystander_distress"
  | "possible_fight"
  | "person_down_with_bystander_attention"
  | "verbal_distress_or_conflict"
  | "camera_healthy";

export interface DetectionLocation {
  lat: number;
  lng: number;
}

/**
 * Normalized detection used by the incident engine.
 * - Legacy ingest: CLAUDE.md shape (no `safety`).
 * - Person 1 ingest: includes `safety` + `summary`; optional location / motionless_duration.
 */
export interface DetectionEvent {
  camera_id: string;
  timestamp: string;
  location: DetectionLocation;
  /** Legacy enum values or Person 1 model output strings */
  event_type: DetectionEventType | string;
  confidence: number;
  audio_distress: boolean;
  motionless_duration: number;
  /** Person 1 only */
  safety?: "safe" | "danger";
  summary?: string;
  /** AI-generated plain-English explanation of why this was flagged */
  reason?: string;
  /** ML-provided severity hint (overrides rule-based severity when present) */
  severity_hint?: string;
  /** Normalised motion intensity 0–1 from fusion engine */
  motion_score?: number;
}

/** Incident types (CLAUDE.md §9) + Person 1 event strings stored as `type` */
export type IncidentType =
  | "possible_fall"
  | "person_down"
  | "medical_collapse"
  | "possible_altercation"
  | "distress_audio_only"
  | "collapse_with_bystander_distress"
  | "possible_fight"
  | "person_down_with_bystander_attention"
  | "verbal_distress_or_conflict"
  | "camera_healthy";

export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export type IncidentStatus =
  | "awaiting_review"
  | "confirmed"
  | "false_positive"
  | "escalated"
  | "closed"
  | "monitoring";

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
  /** ISO time from the originating detection (Person 1 / legacy) */
  timestamp?: string;
  location?: DetectionLocation;
  backup_destination?: string;
  /** Plain-English explanation of why this destination was chosen */
  destination_reason?: string;
  event_type?: DetectionEventType | string;
  /** Deduped detections merged into one card */
  occurrence_count?: number;
  /** MP4 danger clip URL (relative, e.g. /clips/INC-007.mp4) */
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

/** Result when a detection is accepted but no incident row is created */
export interface IngestIgnored {
  ignored: true;
  reason: string;
}

export type IngestDetectionResult = IncidentCard | IngestIgnored;

export interface PatchIncidentStatusBody {
  status: IncidentStatus;
}
