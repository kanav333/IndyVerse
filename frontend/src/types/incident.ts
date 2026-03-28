export type IncidentType =
  | 'possible_fall'
  | 'person_down'
  | 'medical_collapse'
  | 'possible_altercation'
  | 'distress_audio_only'

export type Severity = 'low' | 'medium' | 'high'

export type IncidentStatus =
  | 'active'
  | 'responding'
  | 'false_positive'
  | 'resolved'
  | 'needs_review'
  | 'closed'

export type ResponderRecommendation =
  | 'EMS'
  | 'EMS_POLICE'
  | 'FIRE_EMS'
  | 'MONITOR'

export interface HospitalRecommendation {
  primary: string
  backup?: string
  etaMinutes: number
  reason: string
}

export interface IncidentEvidencePoint {
  at: string
  label: string
}

export interface Incident {
  id: string
  title: string
  incidentType: IncidentType
  severity: Severity
  status: IncidentStatus
  confidence: number
  locationLabel: string
  lat?: number
  lng?: number
  cameraId: string
  createdAt: string
  updatedAt?: string
  summary: string
  responders: ResponderRecommendation[]
  hospital: HospitalRecommendation
  rationale: string
  evidenceTimeline?: IncidentEvidencePoint[]
}

export interface ActivityEntry {
  id: string
  incidentId?: string
  typeLabel: string
  severity: Severity
  status: IncidentStatus
  destination: string
  time: string
}

export type SystemHealth = 'online' | 'degraded' | 'offline'

export interface Operator {
  name: string
  role?: string
  avatarUrl?: string
}
