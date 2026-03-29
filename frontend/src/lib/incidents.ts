export type Severity = "critical" | "high" | "medium" | "low"
export type IncidentStatus = "active" | "responding" | "resolved" | "false-positive"

export interface Incident {
  id: string
  type: string
  severity: Severity
  confidence: number
  timestamp: Date
  status: IncidentStatus
  location: string
  locationDetail: string
  summary: string
  evidence: string[]
  timeline: {
    time: Date
    event: string
  }[]
  recommendedResponders: string[]
  recommendedDestination: string
  etaMinutes: number
  rationale: string
}

export const mockIncidents: Incident[] = [
  {
    id: "INC-2024-0847",
    type: "Medical Collapse",
    severity: "critical",
    confidence: 94,
    timestamp: new Date(Date.now() - 2 * 60 * 1000),
    status: "active",
    location: "Monument Circle",
    locationDetail: "Near Soldiers & Sailors Monument, Indianapolis, IN 46204",
    summary: "Individual collapsed near Monument Circle. Camera detected sudden fall with no movement for 45+ seconds. Possible cardiac event or heat-related emergency.",
    evidence: ["Fall detected", "Motionless 45s+", "Bystander gathering"],
    timeline: [
      { time: new Date(Date.now() - 2 * 60 * 1000), event: "Fall detected by Camera IND-MC-04" },
      { time: new Date(Date.now() - 90 * 1000), event: "Motion analysis: Subject motionless" },
      { time: new Date(Date.now() - 60 * 1000), event: "Confidence threshold exceeded (94%)" },
      { time: new Date(Date.now() - 30 * 1000), event: "Incident escalated to operator" },
    ],
    recommendedResponders: ["EMS Unit 12", "Fire Station 7"],
    recommendedDestination: "Eskenazi Hospital ER",
    etaMinutes: 4,
    rationale: "Eskenazi Hospital is 1.2 miles away with current ER capacity at 68%. IU Methodist shows higher wait times.",
  },
  {
    id: "INC-2024-0846",
    type: "Person Down",
    severity: "high",
    confidence: 87,
    timestamp: new Date(Date.now() - 8 * 60 * 1000),
    status: "responding",
    location: "Mass Ave District",
    locationDetail: "600 Block E. Massachusetts Ave, Indianapolis, IN 46204",
    summary: "Individual lying on sidewalk, minimal movement detected. Possible intoxication or medical distress. Area has moderate foot traffic.",
    evidence: ["Person prone", "Limited movement", "Public area"],
    timeline: [
      { time: new Date(Date.now() - 8 * 60 * 1000), event: "Anomaly detected by Camera IND-MA-12" },
      { time: new Date(Date.now() - 7 * 60 * 1000), event: "Classification: Person down" },
      { time: new Date(Date.now() - 5 * 60 * 1000), event: "EMS Unit 8 dispatched" },
    ],
    recommendedResponders: ["EMS Unit 8"],
    recommendedDestination: "Community East Hospital",
    etaMinutes: 6,
    rationale: "Non-critical case routed to Community East to balance ER load across metro area.",
  },
  {
    id: "INC-2024-0845",
    type: "Possible Altercation",
    severity: "medium",
    confidence: 72,
    timestamp: new Date(Date.now() - 15 * 60 * 1000),
    status: "active",
    location: "Circle Centre Mall",
    locationDetail: "Circle Centre Mall - Level 2 Food Court, Indianapolis, IN 46204",
    summary: "Elevated voices and aggressive posturing detected between two individuals. No physical contact observed yet. Security notified.",
    evidence: ["Raised voices", "Aggressive posture", "Crowd forming"],
    timeline: [
      { time: new Date(Date.now() - 15 * 60 * 1000), event: "Audio anomaly detected" },
      { time: new Date(Date.now() - 14 * 60 * 1000), event: "Visual confirmation of altercation posture" },
      { time: new Date(Date.now() - 12 * 60 * 1000), event: "Mall security notified" },
    ],
    recommendedResponders: ["IMPD Unit 42", "Mall Security"],
    recommendedDestination: "N/A",
    etaMinutes: 3,
    rationale: "Police presence recommended for de-escalation. Mall security already en route.",
  },
  {
    id: "INC-2024-0844",
    type: "Distress Audio Only",
    severity: "medium",
    confidence: 65,
    timestamp: new Date(Date.now() - 22 * 60 * 1000),
    status: "active",
    location: "White River Trail",
    locationDetail: "White River State Park Trail, near Eiteljorg Museum",
    summary: "Audio sensors detected distress call pattern. No visual confirmation available due to limited camera coverage. Requires physical verification.",
    evidence: ["Distress audio", "No visual", "Remote location"],
    timeline: [
      { time: new Date(Date.now() - 22 * 60 * 1000), event: "Audio anomaly detected" },
      { time: new Date(Date.now() - 20 * 60 * 1000), event: "Pattern matched to distress call" },
      { time: new Date(Date.now() - 18 * 60 * 1000), event: "Awaiting operator verification" },
    ],
    recommendedResponders: ["IMPD Unit 15", "Park Ranger"],
    recommendedDestination: "TBD",
    etaMinutes: 7,
    rationale: "Closest available unit dispatched. Recommend visual confirmation before escalating resources.",
  },
  {
    id: "INC-2024-0843",
    type: "Vehicle Accident",
    severity: "low",
    confidence: 91,
    timestamp: new Date(Date.now() - 35 * 60 * 1000),
    status: "resolved",
    location: "I-70 & I-65 Junction",
    locationDetail: "Interstate 70 Eastbound at I-65 Interchange",
    summary: "Minor fender bender, vehicles pulled to shoulder. No injuries apparent. Traffic flow minimally impacted.",
    evidence: ["Vehicle collision", "Shoulder stop", "No injuries visible"],
    timeline: [
      { time: new Date(Date.now() - 35 * 60 * 1000), event: "Collision detected" },
      { time: new Date(Date.now() - 33 * 60 * 1000), event: "Vehicles moved to shoulder" },
      { time: new Date(Date.now() - 25 * 60 * 1000), event: "ISP Unit arrived on scene" },
      { time: new Date(Date.now() - 10 * 60 * 1000), event: "Scene cleared" },
    ],
    recommendedResponders: ["ISP Unit 7"],
    recommendedDestination: "N/A",
    etaMinutes: 0,
    rationale: "Incident resolved. No medical transport required.",
  },
]

export const recentActivity = [
  {
    id: "INC-2024-0842",
    type: "Medical Emergency",
    severity: "critical" as Severity,
    status: "resolved" as IncidentStatus,
    destination: "IU Methodist ER",
    timestamp: new Date(Date.now() - 45 * 60 * 1000),
  },
  {
    id: "INC-2024-0841",
    type: "Suspicious Activity",
    severity: "low" as Severity,
    status: "false-positive" as IncidentStatus,
    destination: "N/A",
    timestamp: new Date(Date.now() - 52 * 60 * 1000),
  },
  {
    id: "INC-2024-0840",
    type: "Person Down",
    severity: "high" as Severity,
    status: "resolved" as IncidentStatus,
    destination: "Eskenazi ER",
    timestamp: new Date(Date.now() - 78 * 60 * 1000),
  },
  {
    id: "INC-2024-0839",
    type: "Traffic Incident",
    severity: "medium" as Severity,
    status: "resolved" as IncidentStatus,
    destination: "N/A",
    timestamp: new Date(Date.now() - 95 * 60 * 1000),
  },
  {
    id: "INC-2024-0838",
    type: "Altercation",
    severity: "medium" as Severity,
    status: "resolved" as IncidentStatus,
    destination: "N/A",
    timestamp: new Date(Date.now() - 120 * 60 * 1000),
  },
]

/** Rows for analytics / history views (queue + archived samples). */
export interface ActivityRow {
  id: string
  type: string
  severity: Severity
  status: IncidentStatus
  destination: string
  timestamp: Date
}

/** Combined activity: live queue incidents plus recent archived rows, newest first. */
export function getAllActivityRows(): ActivityRow[] {
  const fromQueue: ActivityRow[] = mockIncidents.map((i) => ({
    id: i.id,
    type: i.type,
    severity: i.severity,
    status: i.status,
    destination: i.recommendedDestination,
    timestamp: i.timestamp,
  }))
  const merged = [...fromQueue, ...recentActivity]
  merged.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  return merged
}
