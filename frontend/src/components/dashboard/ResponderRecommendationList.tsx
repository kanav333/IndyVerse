import type { ResponderRecommendation } from '../../types/incident'

const copy: Record<ResponderRecommendation, { title: string; detail: string }> = {
  EMS: {
    title: 'Emergency Medical Services',
    detail: 'Primary medical response and transport.',
  },
  EMS_POLICE: {
    title: 'EMS + Law Enforcement',
    detail: 'Coordinated medical and police response.',
  },
  FIRE_EMS: {
    title: 'Fire + EMS',
    detail: 'Rescue and medical support (demo rule).',
  },
  MONITOR: {
    title: 'Monitor only',
    detail: 'Hold resources; continue observation on feed.',
  },
}

type ResponderRecommendationListProps = {
  responders: ResponderRecommendation[]
}

export function ResponderRecommendationList({
  responders,
}: ResponderRecommendationListProps) {
  return (
    <ul className="space-y-1.5">
      {responders.map((r) => (
        <li
          key={r}
          title={copy[r].detail}
          className="rounded-lg border border-iv-border/35 bg-iv-elevated/30 px-3.5 py-2.5"
        >
          <p className="text-[13px] font-medium leading-snug text-iv-text">{copy[r].title}</p>
        </li>
      ))}
    </ul>
  )
}
