import type { Incident, Operator, SystemHealth } from '../types/incident'

export const mockOperator: Operator = {
  name: 'Alex Rivera',
  role: 'Lead Operator',
}

export const mockCamerasActive = 3

export const mockSystemHealth: SystemHealth = 'online'

const base = '2026-03-28T'

export const mockIncidents: Incident[] = [
  {
    id: 'INV-2841',
    title: 'Medical Collapse — Monument Circle',
    incidentType: 'medical_collapse',
    severity: 'high',
    status: 'active',
    confidence: 0.91,
    locationLabel: 'Monument Circle, Indianapolis',
    lat: 39.7684,
    lng: -86.1581,
    cameraId: 'iphone_cam_circle_01',
    createdAt: `${base}14:12:03.000Z`,
    summary:
      'Vision pipeline detected a sudden vertical-to-ground transition followed by a sustained prone posture. Audio channel flagged a short distress vocalization. Confidence is elevated due to motionless persistence exceeding 8 seconds.',
    responders: ['EMS'],
    hospital: {
      primary: 'IU Health Methodist Hospital — Emergency Department',
      backup: 'Eskenazi Health — Emergency Department',
      etaMinutes: 6,
      reason:
        'Nearest Level I trauma-capable ER for high-severity medical collapse with downtown traffic patterns applied.',
    },
    rationale:
      'Single victim on ground, no third-party threat cues. EMS-first response per IndyVerse triage rules; police standby not indicated.',
    evidenceTimeline: [
      { at: `${base}14:12:03.000Z`, label: 'Fall-like kinematics' },
      { at: `${base}14:12:06.000Z`, label: 'Person down — prone' },
      { at: `${base}14:12:11.000Z`, label: 'Motionless hold' },
    ],
  },
  {
    id: 'INV-2837',
    title: 'Person Down — Georgia Street',
    incidentType: 'person_down',
    severity: 'medium',
    status: 'responding',
    confidence: 0.78,
    locationLabel: 'Georgia St & Meridian St',
    lat: 39.7661,
    lng: -86.1564,
    cameraId: 'iphone_cam_georgia_02',
    createdAt: `${base}13:48:22.000Z`,
    summary:
      'Subject remained seated then transitioned to supine on sidewalk. No weapon-like motion detected. Crowd density moderate; partial occlusion on lower limbs.',
    responders: ['EMS'],
    hospital: {
      primary: 'Eskenazi Health — Emergency Department',
      backup: 'Community East Hospital — ER',
      etaMinutes: 9,
      reason:
        'Closest ER with current mocked routing; severity medium supports standard ER intake.',
    },
    rationale:
      'Visual persistence of person-down state without altercation signatures. Recommend EMS dispatch and on-scene assessment.',
    evidenceTimeline: [
      { at: `${base}13:48:22.000Z`, label: 'Posture: down' },
      { at: `${base}13:48:40.000Z`, label: 'Still down' },
    ],
  },
  {
    id: 'INV-2835',
    title: 'Possible Altercation — Wholesale District',
    incidentType: 'possible_altercation',
    severity: 'high',
    status: 'active',
    confidence: 0.72,
    locationLabel: 'S Meridian St near Lucas Oil Stadium',
    lat: 39.7601,
    lng: -86.1635,
    cameraId: 'iphone_cam_stadium_04',
    createdAt: `${base}13:31:09.000Z`,
    summary:
      'Rapid lateral movements and close proximity between two individuals. Pushing-like motion detected; audio inconclusive (street noise). Treat as possible public disturbance with injury risk.',
    responders: ['EMS_POLICE'],
    hospital: {
      primary: 'IU Health Methodist Hospital — Emergency Department',
      backup: 'Sidney & Lois Eskenazi Hospital — ER',
      etaMinutes: 7,
      reason:
        'Combined law-enforcement and medical pathway; Methodist ER used for demo routing from stadium vicinity.',
    },
    rationale:
      'Potential interpersonal violence with possible injury — dual EMS + police recommendation per fusion rules.',
    evidenceTimeline: [
      { at: `${base}13:31:09.000Z`, label: 'Close proximity event' },
      { at: `${base}13:31:14.000Z`, label: 'Rapid motion cluster' },
    ],
  },
  {
    id: 'INV-2829',
    title: 'Possible Fall — Massachusetts Ave',
    incidentType: 'possible_fall',
    severity: 'low',
    status: 'false_positive',
    confidence: 0.44,
    locationLabel: 'Mass Ave Arts District',
    lat: 39.7769,
    lng: -86.1456,
    cameraId: 'iphone_cam_mass_03',
    createdAt: `${base}12:05:51.000Z`,
    summary:
      'Brief floor-level bounding box; subject stood within 3 seconds. Likely camera angle / seating false positive. Audio clean.',
    responders: ['MONITOR'],
    hospital: {
      primary: 'Urgent Care — Community Health Network (mock)',
      backup: 'IU Health Urgent Care — Downtown',
      etaMinutes: 14,
      reason:
        'Low severity; urgent care placeholder for demo when confidence does not support ER pre-alert.',
    },
    rationale:
      'Confidence below escalation threshold; maintain watch on feed without full resource commit.',
    evidenceTimeline: [{ at: `${base}12:05:51.000Z`, label: 'Brief low posture' }],
  },
  {
    id: 'INV-2824',
    title: 'Distress Audio — Near Canal Walk',
    incidentType: 'distress_audio_only',
    severity: 'medium',
    status: 'resolved',
    confidence: 0.61,
    locationLabel: 'Canal Walk — west segment',
    lat: 39.7712,
    lng: -86.1675,
    cameraId: 'iphone_cam_canal_02',
    createdAt: `${base}11:22:18.000Z`,
    summary:
      'Keyword-adjacent distress and elevated volume spike with limited visual corroboration. Incident closed after operator review — ambient event.',
    responders: ['MONITOR'],
    hospital: {
      primary: 'Eskenazi Health — Emergency Department',
      backup: 'Methodist Hospital — ER',
      etaMinutes: 11,
      reason: 'Historical record; destination shown for audit trail in demo data.',
    },
    rationale:
      'Audio-only signal with moderate confidence; monitor-first unless visual confirmation arrives.',
    evidenceTimeline: [
      { at: `${base}11:22:18.000Z`, label: 'Audio spike' },
      { at: `${base}11:22:25.000Z`, label: 'No visual match' },
    ],
  },
]

export function countIncidentsToday(incidents: Incident[]): {
  active: number
  totalToday: number
} {
  const active = incidents.filter(
    (i) => i.status === 'active' || i.status === 'responding',
  ).length
  return { active, totalToday: incidents.length }
}
