import { Form, Link, useLoaderData, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { SelectField } from '@/components/fields'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { loadGymContext, useShellData } from '@/shell/gymContext'
import { SchedulingTabs } from './SchedulingTabs'
import { activities, addDays, dayLabel, mondayOf, sessions, todayIn, type Session } from './api'

// `/horario`: one week of sessions, Monday to Sunday, by day. Filters by branch, activity and leader;
// booked and free places; a leader's overlapping sessions and a deactivated leader are marked.

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const today = todayIn((await loadGymContext()).timezone)
  const week = mondayOf(url.searchParams.get('semana') ?? today)
  const filters = {
    branchId: url.searchParams.get('sede') ?? undefined,
    activityId: url.searchParams.get('actividad') ?? undefined,
    leaderStaffId: url.searchParams.get('lider') ?? undefined,
  }
  const [page, offered] = await Promise.all([sessions({ from: week, to: addDays(week, 6), ...filters }), activities({ status: 'ACTIVE' })])
  return { week, today, filters, page, offered: offered.items }
}

function SessionRow({ s }: { s: Session }) {
  const cancelled = s.status === 'CANCELLED'
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line py-2 last:border-0">
      <span className="w-28 font-medium tabular-nums">
        {s.startTime}–{s.endTime}
      </span>
      <Link to={`/horario/sesiones/${s.sessionId}`} className={cancelled ? 'line-through' : undefined}>
        {s.activityName}
      </Link>
      <span className="text-sm text-muted-ink">{s.branchName ?? 'Sede'}</span>
      <span className="text-sm text-muted-ink">{s.leaderName ?? 'Responsable'}</span>
      <span className="text-sm tabular-nums">
        {s.booked}/{s.capacity} reservas · {s.free} libres
      </span>
      {cancelled && <StatusBadge tone="neutral">Cancelada</StatusBadge>}
      {!cancelled && s.overlapsLeader && <StatusBadge tone="warning">Responsable con otra sesión a la vez</StatusBadge>}
      {!cancelled && s.leaderInactive && <StatusBadge tone="warning">Necesita responsable</StatusBadge>}
    </li>
  )
}

export function Component() {
  const { week, today, filters, page, offered } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const submit = useSubmit()
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))
  const leaders = [...new Map(page.items.map((s) => [s.leaderStaffId, s.leaderName ?? 'Responsable'])).entries()]
  const at = (semana: string) => `?${new URLSearchParams(Object.entries({ semana, sede: filters.branchId, actividad: filters.activityId, lider: filters.leaderStaffId }).filter((e): e is [string, string] => Boolean(e[1])))}`

  return (
    <>
      <PageHeader
        title="Horario"
        actions={
          <>
            <Action to="/horario/sesiones/nueva" variant="outline" needs={{ all: ['sessions.write', 'staff.read'] }}>
              Sesión única
            </Action>
            <Action to="/horario/series/nueva" needs={{ all: ['sessions.write', 'staff.read'] }}>
              Nueva serie
            </Action>
          </>
        }
      />
      <SchedulingTabs />
      <Form className="flex flex-wrap items-end gap-3" onChange={(event) => void submit(event.currentTarget, { replace: true })}>
        <input type="hidden" name="semana" value={week} />
        {branches.length > 0 && <SelectField name="sede" label="Sede" defaultValue={filters.branchId ?? ''} options={[['', 'Todas'], ...branches.map((b) => [b.branchId, b.name] as const)]} />}
        <SelectField name="actividad" label="Actividad" defaultValue={filters.activityId ?? ''} options={[['', 'Todas'], ...offered.map((a) => [a.activityId, a.name] as const)]} />
        <SelectField name="lider" label="Responsable" defaultValue={filters.leaderStaffId ?? ''} options={[['', 'Todos'], ...leaders]} />
      </Form>
      <nav aria-label="Semana" className="flex items-center gap-3 text-sm">
        <Link to={at(addDays(week, -7))}>Semana anterior</Link>
        <span className="font-medium">
          {dayLabel(week)} – {dayLabel(addDays(week, 6))}
        </span>
        <Link to={at(addDays(week, 7))}>Semana siguiente</Link>
        {week !== mondayOf(today) && <Link to={at(today)}>Esta semana</Link>}
      </nav>
      {page.items.length === 0 ? (
        <EmptyState title="No hay sesiones esta semana" text="Programa una serie o una sesión única." />
      ) : (
        <div className="flex flex-col gap-4">
          {days.map((day) => {
            const ofDay = page.items.filter((s) => s.localDate === day)
            return (
              <section key={day} aria-labelledby={`dia-${day}`} className="rounded-xl border border-line bg-surface p-4">
                <h2 id={`dia-${day}`} className="mb-2 text-base capitalize">
                  {dayLabel(day)}
                </h2>
                {ofDay.length === 0 ? (
                  <p className="text-sm text-muted-ink">Sin sesiones.</p>
                ) : (
                  <ul>
                    {ofDay.map((s) => (
                      <SessionRow key={s.sessionId} s={s} />
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
          {page.nextCursor && <p className="text-sm text-muted-ink">Hay más sesiones de las que caben; filtra por sede o actividad.</p>}
        </div>
      )}
    </>
  )
}
