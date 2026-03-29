import { cn } from "../lib/utils";
import type { DashboardIncident } from "../types/incident";
import { formatTime, severityStyles, statusStyles } from "../styles/labels";

export type ActivityRow = {
  id: string;
  type: string;
  severity: DashboardIncident["severity"];
  status: DashboardIncident["status"];
  destination: string;
  timestamp: Date;
};

export function ActivityTable({
  rows,
  className,
}: {
  rows: ActivityRow[];
  className?: string;
}) {
  return (
    <div className={cn("overflow-auto", className)}>
      <table className="w-full min-w-[800px]">
        <thead>
          <tr className="border-b border-border bg-secondary/30 sticky top-0 z-10">
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              ID
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Type
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Severity
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Status
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Destination
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Time
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((e) => {
            const t = severityStyles[e.severity];
            const n = statusStyles[e.status];
            return (
              <tr key={e.id} className="hover:bg-accent/30 transition-colors">
                <td className="px-4 py-3 text-sm font-mono text-foreground">{e.id}</td>
                <td className="px-4 py-3 text-sm text-foreground">{e.type}</td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide",
                      t.bg,
                      t.text
                    )}
                  >
                    {t.label}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn("px-2 py-0.5 rounded text-[10px] font-medium", n.bg, n.text)}
                  >
                    {n.label}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">{e.destination}</td>
                <td className="px-4 py-3 text-sm text-muted-foreground">{formatTime(e.timestamp)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
