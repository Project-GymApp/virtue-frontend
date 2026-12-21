import { useLoaderData } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader } from '@/components/page'
import { useMorePages } from '@/lib/useMorePages'
import { SchedulingTabs } from './SchedulingTabs'
import { dayLabel, leaderlessSessions, type Session } from './api'

// `/horario/sin-instructor`: sessions ahead whose leader was deactivated. They keep their bookings;
// each row opens the session, where another person is chosen.

export const loader = () => leaderlessSessions()

const columns: Column<Session>[] = [
  { header: 'Actividad', cell: (s) => s.activityName },
  { header: 'Cuándo', cell: (s) => `${dayLabel(s.localDate)}, ${s.startTime}–${s.endTime}` },
  { header: 'Sede', cell: (s) => s.branchName ?? 'Sede' },
  { header: 'La dirigía', cell: (s) => s.leaderName ?? 'Responsable' },
  { header: 'Reservas', cell: (s) => `${s.booked}/${s.capacity}`, figures: true },
]

export function Component() {
  const { rows, loadMore, loading } = useMorePages(useLoaderData<typeof loader>(), leaderlessSessions)
  return (
    <>
      <PageHeader title="Horario" description="Sesiones por venir cuya persona responsable fue desactivada. Ábrelas para elegir quién las dirige; las reservas se conservan." />
      <SchedulingTabs />
      {rows.length === 0 ? (
        <EmptyState title="Ninguna sesión necesita instructor" />
      ) : (
        <DataList label="Necesitan instructor" rows={rows} columns={columns} rowKey={(s) => s.sessionId} rowHref={(s) => `/horario/sesiones/${s.sessionId}`} onLoadMore={loadMore} loadingMore={loading} />
      )}
    </>
  )
}
