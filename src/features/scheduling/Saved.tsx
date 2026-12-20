import { Link } from 'react-router'
import { dayLabel, type Warning } from './api'

/** What was saved, and the leader's other sessions at the same time (FR-006a): nothing was refused. */
export function Saved({ title, week, warnings }: { title: string; week: string; warnings: Warning[] }) {
  const overlaps = warnings.flatMap((w) => w.sessions)
  return (
    <output className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
      <h2 className="text-lg">{title}</h2>
      {overlaps.length > 0 && (
        <>
          <p className="text-sm">El responsable ya tiene a la misma hora:</p>
          <ul className="list-disc pl-5 text-sm">
            {overlaps.map((o) => (
              <li key={o.sessionId}>
                {o.activityName}, {dayLabel(o.localDate)} {o.startTime}–{o.endTime}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-ink">Si no es a propósito, cambia el responsable de una de ellas.</p>
        </>
      )}
      <Link to={`/horario?semana=${week}`} className="text-sm">
        Ver en el horario
      </Link>
    </output>
  )
}
