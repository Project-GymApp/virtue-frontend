import { Form, useLoaderData, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { SelectField } from '@/components/fields'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { useMorePages } from '@/lib/useMorePages'
import { SchedulingTabs } from './SchedulingTabs'
import { KINDS, activities, type Activity } from './api'

// `/horario/actividades`: what the gym offers, active or archived. An archived activity stays here.

function filtersOf(url: URL) {
  return { status: url.searchParams.get('estado') === 'archivadas' ? 'ARCHIVED' : 'ACTIVE' }
}

export async function loader({ request }: LoaderFunctionArgs) {
  const filters = filtersOf(new URL(request.url))
  return { filters, page: await activities(filters) }
}

const columns: Column<Activity>[] = [
  { header: 'Actividad', cell: (a) => a.name },
  { header: 'Tipo', cell: (a) => KINDS[a.kind] },
  { header: 'Estado', cell: (a) => (a.status === 'ACTIVE' ? <StatusBadge tone="positive">Activa</StatusBadge> : <StatusBadge tone="neutral">Archivada</StatusBadge>) },
]

export function Component() {
  const { filters, page } = useLoaderData<typeof loader>()
  const submit = useSubmit()
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => activities({ ...filters, cursor }))
  return (
    <>
      <PageHeader title="Horario" actions={<Action to="/horario/actividades/nueva" needs={{ all: ['activities.write'] }}>Nueva actividad</Action>} />
      <SchedulingTabs />
      <Form className="flex flex-wrap items-end gap-3" onChange={(event) => void submit(event.currentTarget, { replace: true })}>
        <SelectField
          name="estado"
          label="Estado"
          defaultValue={filters.status === 'ARCHIVED' ? 'archivadas' : 'activas'}
          options={[
            ['activas', 'Activas'],
            ['archivadas', 'Archivadas'],
          ]}
        />
      </Form>
      {rows.length === 0 ? (
        <EmptyState
          title={filters.status === 'ARCHIVED' ? 'No hay actividades archivadas' : 'Aún no hay actividades'}
          text={filters.status === 'ARCHIVED' ? undefined : 'Crea una actividad para poder programar sesiones.'}
        />
      ) : (
        <DataList
          key={filters.status}
          label="Actividades"
          rows={rows}
          columns={columns}
          rowKey={(a) => a.activityId}
          rowHref={(a) => `/horario/actividades/${a.activityId}`}
          onLoadMore={loadMore}
          loadingMore={loading}
        />
      )}
    </>
  )
}
