export type Incident = {
  incident_id: string;
  type: "medical_collapse" | "person_down" | "possible_altercation" | "needs_review";
  summary: string;
  severity: "low" | "medium" | "high";
  confidence: number;
  status: "awaiting_review" | "confirmed" | "false_positive" | "closed";
  recommended_responders: string[];
  recommended_destination: string;
  eta_minutes: number;
  location: {
    lat: number;
    lng: number;
    address?: string;
  };
  timestamp: string;
  voice_alert_url?: string;
  source?: string;
};

export type Hospital = {
  name: string;
  lat: number;
  lng: number;
  type: "ER" | "Urgent Care" | "Hospital";
  traumaLevel?: string;
  address: string;
};

export type CameraSource = {
  camera_id: string;
  name: string;
  lat: number;
  lng: number;
  address: string;
  zone?: string;
};
