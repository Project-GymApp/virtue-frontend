import { Form, useLoaderData, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { SelectField } from '@/components/fields'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { Money } from '@/components/values'
import { useMorePages } from '@/lib/useMorePages'
import { useShellData } from '@/shell/gymContext'
import { CatalogTabs } from '../CatalogTabs'
import { duration, plans, type Plan } from '../api'

// `/catalogo/planes` (FR-042, US6-1): active plans, or archived ones, optionally offered at one branch.
// An archived plan stays here, marked; nothing is deleted.

function filtersOf(url: URL) {
  return { status: url.searchParams.get('estado') === 'archivados' ? 'ARCHIVED' : 'ACTIVE', branchId: url.searchParams.get('sede') ?? undefined }
}

export async function loader({ request }: LoaderFunctionArgs) {
  const filters = filtersOf(new URL(request.url))
  return { filters, page: await plans(filters) }
}

function columnsFor(branchName: (id: string) => string): Column<Plan>[] {
  return [
    { header: 'Plan', cell: (p) => p.name },
    { header: 'Duración', cell: (p) => duration(p.durationValue, p.durationUnit) },
    { header: 'Precio', cell: (p) => <Money amount={p.basePrice} />, figures: true },
    { header: 'Sedes', cell: (p) => (p.branchIds.length === 0 ? 'Ninguna' : p.branchIds.map(branchName).join(', ')) },
    { header: 'Estado', cell: (p) => (p.status === 'ACTIVE' ? <StatusBadge tone="positive">Activo</StatusBadge> : <StatusBadge tone="neutral">Archivado</StatusBadge>) },
  ]
}

export function Component() {
  const { filters, page } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const submit = useSubmit()
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => plans({ ...filters, cursor }))
  const branchName = (id: string) => branches.find((b) => b.branchId === id)?.name ?? 'Sede cerrada'

  return (
    <>
      <PageHeader title="Catálogo" actions={<Action to="/catalogo/planes/nuevo">Nuevo plan</Action>} />
      <CatalogTabs />
      <Form
        className="flex flex-wrap items-end gap-3"
        onChange={(event) => {
          const form = new FormData(event.currentTarget)
          for (const [name, value] of [...form]) if (value === '' || (name === 'estado' && value === 'activos')) form.delete(name)
          void submit(form, { replace: true })
        }}
      >
        <SelectField
          name="estado"
          label="Estado"
          defaultValue={filters.status === 'ARCHIVED' ? 'archivados' : 'activos'}
          options={[
            ['activos', 'Activos'],
            ['archivados', 'Archivados'],
          ]}
        />
        {branches.length > 0 && (
          <SelectField name="sede" label="Sede" defaultValue={filters.branchId ?? ''} options={[['', 'Todas'], ...branches.map((b) => [b.branchId, b.name] as const)]} />
        )}
      </Form>
      {rows.length === 0 ? (
        <EmptyState
          title={filters.status === 'ARCHIVED' ? 'No hay planes archivados' : 'Aún no hay planes activos'}
          text={filters.status === 'ARCHIVED' ? undefined : 'Sin un plan activo en una sede no se puede inscribir a nadie en ella.'}
        />
      ) : (
        <DataList
          key={`${filters.status}:${filters.branchId}`}
          label="Planes"
          rows={rows}
          columns={columnsFor(branchName)}
          rowKey={(p) => p.planId}
          rowHref={(p) => `/catalogo/planes/${p.planId}`}
          onLoadMore={loadMore}
          loadingMore={loading}
        />
      )}
    </>
  )
}
