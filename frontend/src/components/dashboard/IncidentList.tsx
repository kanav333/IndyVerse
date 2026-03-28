import { IncidentListItem } from './IncidentListItem'
import type { Incident } from '../../types/incident'

type IncidentListProps = {
  incidents: Incident[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function IncidentList({
  incidents,
  selectedId,
  onSelect,
}: IncidentListProps) {
  return (
    <div className="flex flex-col gap-3">
      {incidents.map((inc) => (
        <IncidentListItem
          key={inc.id}
          incident={inc}
          selected={inc.id === selectedId}
          onSelect={() => onSelect(inc.id)}
        />
      ))}
    </div>
  )
}
