import { Link, useLoaderData } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { DateText, Money } from '@/components/values'
import { openOrders, type StaffOrder } from '@/features/sales/api'
import type { Page } from '@/lib/useMorePages'
import { useMorePages } from '@/lib/useMorePages'
import { useShellData } from '@/shell/gymContext'
import { awaitingEnrollment, type OnlineRegistrant } from './api'

type Row = OnlineRegistrant & { order?: StaffOrder | 'unknown' }

async function withOrders<P extends Page<OnlineRegistrant>>(page: P): Promise<P & { items: Row[] }> {
  if (page.items.length === 0) return page
  const orders = await openOrders(page.items.map((one) => one.clientId)).catch(() => null)
  return { ...page, items: page.items.map((one) => ({ ...one, order: orders ? orders.find((order) => order.clientId === one.clientId) : 'unknown' })) }
}

const load = (cursor?: string) => awaitingEnrollment({ limit: 50, cursor }).then(withOrders)

export const loader = () => load()

function columnsFor(branchName: (id: string) => string | undefined): Column<Row>[] {
  return [
    {
      header: 'Cliente',
      cell: (r) => (
        <span className="flex flex-col">
          <Link to={`/clientes/${r.clientId}`} className="font-medium">
            {r.displayName}
          </Link>
          <span className="text-xs font-normal text-muted-ink">
            Se registró el <DateText value={r.registeredAt} withTime />
          </span>
        </span>
      ),
    },
    {
      header: 'Pedido',
      cell: ({ order }) =>
        order === 'unknown' ? (
          'No se pudo consultar'
        ) : order ? (
          <span className="flex flex-col">
            <span>
              {order.planName}
              {branchName(order.branchId) && ` en ${branchName(order.branchId)}`}, <Money amount={order.total} currency={order.currency} />
            </span>
            <span className="text-xs text-muted-ink">
              Le guarda el precio hasta el <DateText value={order.holdsUntil} withTime />
            </span>
          </span>
        ) : (
          'Sin pedido'
        ),
    },
    { header: 'Contacto', cell: (r) => r.phone ?? r.email ?? '—' },
    {
      header: 'Documento',
      cell: (r) =>
        r.documentMatch ? (
          <StatusBadge tone="warning">Igual al de {r.documentMatch.displayName}</StatusBadge>
        ) : (
          <StatusBadge tone={r.documentChecked ? 'positive' : 'neutral'}>{r.documentChecked ? 'Documento revisado' : 'Documento sin revisar'}</StatusBadge>
        ),
    },
    {
      header: 'Acciones',
      action: true,
      cell: (r) => (
        <Action variant="outline" to={`/clientes/${r.clientId}/inscribir`} aria-label={`Inscribir a ${r.displayName}`}>
          Inscribir
        </Action>
      ),
    },
  ]
}

export function Component() {
  const page = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const { rows, loadMore, loading } = useMorePages<Row>(page, load)
  const columns = columnsFor((id) => branches.find((branch) => branch.branchId === id)?.name)
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/clientes">Clientes</Link> / Registrados en línea
      </nav>
      <PageHeader title="Registrados en línea" description="Se registraron en la página del gimnasio y todavía no han tenido una membresía." />
      {rows.some((row) => row.order === 'unknown') && <Unavailable what="Sus pedidos" detail="El servicio de membresías y pagos no responde. Puedes ver a las personas, no lo que pidieron." />}
      {rows.length === 0 ? (
        <EmptyState title="Nadie por inscribir" text="Cuando alguien se registre en la página del gimnasio, aparecerá aquí hasta que tenga su primera membresía." />
      ) : (
        <DataList label="Registrados en línea" rows={rows} columns={columns} rowKey={(r) => r.clientId} onLoadMore={loadMore} loadingMore={loading} />
      )}
    </>
  )
}
