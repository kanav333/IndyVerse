import type { IncidentStatus } from '../types/incident'

export const incidentStatusLabel: Record<IncidentStatus, string> = {
  active: 'Active',
  responding: 'Responding',
  false_positive: 'False Positive',
  resolved: 'Resolved',
  needs_review: 'Needs Review',
  closed: 'Closed',
}
