import { useLoaderData } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { useMorePages } from '@/lib/useMorePages'
import { roles, type Role } from './api'

// `/roles` (FR-051): the gym's roles, the protected owner role marked.

export const loader = () => roles()

const COLUMNS: Column<Role>[] = [
  {
    header: 'Rol',
    cell: (role) => (
      <span className="flex flex-col">
        <span>{role.name}</span>
        {role.description && <span className="text-xs font-normal text-muted-ink">{role.description}</span>}
      </span>
    ),
  },
  { header: 'Permisos', cell: (role) => (role.protected ? 'Todos' : role.permissions.length) },
  {
    header: 'Estado',
    cell: (role) =>
      role.protected ? (
        <StatusBadge tone="positive">Protegido</StatusBadge>
      ) : role.status === 'ACTIVE' ? (
        <StatusBadge tone="positive">Activo</StatusBadge>
      ) : (
        <StatusBadge tone="neutral">Inactivo</StatusBadge>
      ),
  },
]

export function Component() {
  const first = useLoaderData<typeof loader>()
  const { rows, loadMore, loading } = useMorePages(first, roles)
  const create = (
    <Action to="/roles/nuevo" needs={{ all: ['roles.write'] }}>
      Nuevo rol
    </Action>
  )
  return (
    <>
      <PageHeader title="Roles" description="Un rol junta permisos para darlos de una vez. Una persona puede tener varios." actions={create} />
      {rows.length === 0 ? (
        <EmptyState title="Aún no hay roles" action={create} />
      ) : (
        <DataList
          label="Roles"
          rows={rows}
          columns={COLUMNS}
          rowKey={(role) => role.roleId}
          rowHref={(role) => `/roles/${role.roleId}`}
          onLoadMore={loadMore}
          loadingMore={loading}
        />
      )}
    </>
  )
}
