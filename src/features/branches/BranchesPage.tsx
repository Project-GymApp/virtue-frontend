import { useLoaderData } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { useMorePages } from '@/lib/useMorePages'
import { branches, type Branch } from './api'

// `/sedes` (FR-041): every branch, open or closed. A closed one is never deleted.

export const loader = () => branches()

const COLUMNS: Column<Branch>[] = [
  { header: 'Sede', cell: (b) => b.name },
  { header: 'Ciudad', cell: (b) => b.city ?? '—' },
  { header: 'Dirección', cell: (b) => b.address ?? '—' },
  { header: 'Estado', cell: (b) => (b.status === 'ACTIVE' ? <StatusBadge tone="positive">Abierta</StatusBadge> : <StatusBadge tone="neutral">Cerrada</StatusBadge>) },
]

export function Component() {
  const first = useLoaderData<typeof loader>()
  const { rows, loadMore, loading } = useMorePages(first, branches)
  return (
    <>
      <PageHeader title="Sedes" actions={<Action to="/sedes/nueva">Nueva sede</Action>} />
      {rows.length === 0 ? (
        <EmptyState title="Aún no hay sedes" text="Crea la primera sede para poder vender planes en ella." action={<Action to="/sedes/nueva">Nueva sede</Action>} />
      ) : (
        <DataList label="Sedes" rows={rows} columns={COLUMNS} rowKey={(b) => b.branchId} rowHref={(b) => `/sedes/${b.branchId}`} onLoadMore={loadMore} loadingMore={loading} />
      )}
    </>
  )
}
