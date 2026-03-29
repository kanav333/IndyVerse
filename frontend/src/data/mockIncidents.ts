import type { Incident, Operator, SystemHealth } from '../types/incident'

export const mockOperator: Operator = {
  name: 'Alex Rivera',
  shiftLine: 'Shift A • Zone 1',
}

export const mockCamerasActive = 47

export const mockSystemHealth: SystemHealth = 'online'

const base = '2026-03-28T'

export const mockIncidents: Incident[] = [
  {
    id: 'INC-2024-0846',
    title: 'Person Down',
    incidentType: 'person_down',
    severity: 'high',
    status: 'responding',
    confidence: 0.87,
    locationLabel: '600 Block E. Massachusetts Ave, Indianapolis, IN 46204',
    lat: 39.7769,
    lng: -86.1456,
    cameraId: 'IND-MA-12',
    createdAt: `${base}20:27:00.000Z`,
    summary:
      'Individual lying on sidewalk with minimal movement detected. Possible medical distress or intoxication; area shows moderate foot traffic. Vision tracks sustained prone posture with no weapon-like motion in frame.',
    responders: ['EMS'],
    hospital: {
      primary: 'Community East Hospital — Emergency Department',
      backup: 'IU Health Methodist Hospital — ER',
      etaMinutes: 8,
      reason:
        'Non-critical case routed to Community East to balance ER load across the metro area while maintaining trauma-capable backup.',
    },
    rationale:
      'Single person down in a public corridor with no third-party threat cues. EMS-first response per IndyVerse triage; police standby not indicated unless scene updates.',
    evidenceChips: ['Person prone', 'Limited movement', 'Public area'],
    detectedSignals: [
      { label: 'Sustained prone posture', source: 'vision' },
      { label: 'Minimal limb motion', source: 'vision' },
      { label: 'Moderate pedestrian traffic', source: 'fusion' },
    ],
    whyFlagged:
      'Down posture persisted across frames while surrounding foot traffic continued — consistent with a real person-down event rather than a brief bend or dropped object.',
    confidenceExplanation:
      '87% combines strong visual agreement on prone hold with scene context; no distress audio in this clip, so fusion weights vision heavily.',
    evidenceTimeline: [
      { at: `${base}20:27:00.000Z`, label: 'Anomaly detected by Camera IND-MA-12' },
      { at: `${base}20:28:00.000Z`, label: 'Classification: Person down' },
      { at: `${base}20:30:00.000Z`, label: 'EMS Unit 8 dispatched' },
    ],
  },
  {
    id: 'INC-2024-0844',
    title: 'Distress Audio Only',
    incidentType: 'distress_audio_only',
    severity: 'medium',
    status: 'active',
    confidence: 0.65,
    locationLabel: 'White River Trail — downtown segment',
    lat: 39.7712,
    lng: -86.1675,
    cameraId: 'IND-WRT-03',
    createdAt: `${base}20:02:18.000Z`,
    summary:
      'Elevated volume and keyword-adjacent distress with limited visual corroboration. Treat as monitor-high until feed confirms subject or ambient noise source.',
    responders: ['MONITOR'],
    hospital: {
      primary: 'Eskenazi Health — Emergency Department',
      backup: 'IU Health Methodist Hospital — ER',
      etaMinutes: 11,
      reason: 'Pre-alert destination if visual confirmation escalates severity.',
    },
    rationale:
      'Audio-only signal with moderate confidence; monitor-first unless vision confirms a subject in distress.',
    evidenceChips: ['Audio spike', 'No visual match', 'Trail camera'],
    detectedSignals: [
      { label: 'Volume spike + distress-like vocalization', source: 'audio' },
      { label: 'No matching visual event in frame', source: 'vision' },
    ],
    whyFlagged:
      'Audio crossed the distress threshold while vision could not corroborate — typical for off-camera or ambient noise along the trail.',
    confidenceExplanation:
      '65% reflects credible audio activation with missing visual confirmation; fusion prevents treating as confirmed on-camera emergency.',
    evidenceTimeline: [
      { at: `${base}20:02:18.000Z`, label: 'Audio spike — distress band' },
      { at: `${base}20:02:25.000Z`, label: 'Vision: no subject lock' },
    ],
  },
  {
    id: 'INC-2024-0842',
    title: 'Medical Collapse',
    incidentType: 'medical_collapse',
    severity: 'high',
    status: 'active',
    confidence: 0.91,
    locationLabel: 'Monument Circle, Indianapolis',
    lat: 39.7684,
    lng: -86.1581,
    cameraId: 'IND-MC-04',
    createdAt: `${base}19:42:03.000Z`,
    summary:
      'Sudden vertical-to-ground transition followed by sustained prone posture. Short distress vocalization on audio. Motionless persistence exceeds fusion threshold.',
    responders: ['EMS'],
    hospital: {
      primary: 'IU Health Methodist Hospital — Emergency Department',
      backup: 'Sidney & Lois Eskenazi Hospital — ER',
      etaMinutes: 6,
      reason:
        'Nearest Level I trauma-capable ER for high-severity medical collapse with downtown traffic patterns applied.',
    },
    rationale:
      'Single victim on ground, no altercation signatures. EMS-first response; IndyPD notified only if scene becomes volatile.',
    evidenceChips: ['Fall-like motion', 'Prone hold', 'Distress audio'],
    detectedSignals: [
      { label: 'Sudden vertical-to-ground transition', source: 'vision' },
      { label: 'Sustained prone posture', source: 'vision' },
      { label: 'Short distress vocalization', source: 'audio' },
      { label: 'Motionless > 8s', source: 'fusion' },
    ],
    whyFlagged:
      'Vision and audio aligned on a collapse-like event with posture held long enough to clear transient occlusion noise.',
    confidenceExplanation:
      '91% combines high visual agreement on fall kinematics and prone hold with corroborating audio.',
    evidenceTimeline: [
      { at: `${base}19:42:03.000Z`, label: 'Fall-like kinematics' },
      { at: `${base}19:42:06.000Z`, label: 'Person down — prone' },
      { at: `${base}19:42:11.000Z`, label: 'Motionless hold' },
    ],
  },
  {
    id: 'INC-2024-0845',
    title: 'Possible Altercation',
    incidentType: 'possible_altercation',
    severity: 'high',
    status: 'active',
    confidence: 0.72,
    locationLabel: 'S Meridian St near Lucas Oil Stadium',
    lat: 39.7601,
    lng: -86.1635,
    cameraId: 'IND-LS-07',
    createdAt: `${base}19:31:09.000Z`,
    summary:
      'Rapid lateral movements and close proximity between two individuals. Pushing-like motion detected; street noise limits audio. Possible public disturbance with injury risk.',
    responders: ['EMS_POLICE'],
    hospital: {
      primary: 'IU Health Methodist Hospital — Emergency Department',
      backup: 'Eskenazi Health — ER',
      etaMinutes: 7,
      reason:
        'Combined law-enforcement and medical pathway from stadium vicinity per demo routing rules.',
    },
    rationale:
      'Potential interpersonal violence with possible injury — dual EMS + police recommendation per fusion rules.',
    evidenceChips: ['Two subjects', 'Rapid motion', 'Crowd noise'],
    detectedSignals: [
      { label: 'Two subjects in close proximity', source: 'vision' },
      { label: 'Rapid lateral / pushing-like motion', source: 'vision' },
      { label: 'Street noise; audio inconclusive', source: 'audio' },
    ],
    whyFlagged:
      'Interpersonal motion pattern exceeded the disturbance threshold with sustained close contact.',
    confidenceExplanation:
      '72% is vision-led; audio did not confirm distress words, so confidence is capped until operators validate.',
    evidenceTimeline: [
      { at: `${base}19:31:09.000Z`, label: 'Close proximity event' },
      { at: `${base}19:31:14.000Z`, label: 'Rapid motion cluster' },
    ],
  },
  {
    id: 'INC-2024-0840',
    title: 'Possible Fall',
    incidentType: 'possible_fall',
    severity: 'low',
    status: 'false_positive',
    confidence: 0.44,
    locationLabel: 'Mass Ave Arts District — Georgia St crossing',
    lat: 39.7661,
    lng: -86.1564,
    cameraId: 'IND-GA-02',
    createdAt: `${base}18:05:51.000Z`,
    summary:
      'Brief floor-level bounding box; subject stood within 3 seconds. Likely camera angle or seating artifact. Audio clean.',
    responders: ['MONITOR'],
    hospital: {
      primary: 'Community Health Network Urgent Care (mock)',
      backup: 'IU Health Urgent Care — Downtown',
      etaMinutes: 14,
      reason: 'Low severity; urgent care placeholder when confidence does not support ER pre-alert.',
    },
    rationale:
      'Confidence below escalation threshold; maintain watch on feed without full resource commit.',
    evidenceChips: ['Brief low posture', 'Quick recovery', 'No distress audio'],
    detectedSignals: [
      { label: 'Brief floor-level detection', source: 'vision' },
      { label: 'Subject upright within 3s', source: 'vision' },
      { label: 'No distress audio', source: 'audio' },
    ],
    whyFlagged:
      'Opened on low-posture detection, then downgraded when rapid recovery indicated likely false positive.',
    confidenceExplanation:
      '44% is intentionally low: short duration and quick recovery match false-positive patterns.',
    evidenceTimeline: [{ at: `${base}18:05:51.000Z`, label: 'Brief low posture' }],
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
