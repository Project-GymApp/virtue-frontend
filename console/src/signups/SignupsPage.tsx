import { useLoaderData, useNavigation, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { useMorePages } from '@/lib/useMorePages'
import { When } from '../values'
import { findSignups, type Signup, type State } from './api'
import { STATE, doing } from './words'

// `/registros`: gyms joining. Those that need someone come first: they are what the page opens on.

const SHOW: Record<string, State | 'ALL'> = { todos: 'ALL', 'por-confirmar': 'PENDING', creandose: 'SETTING_UP', fallidos: 'FAILED', listos: 'DONE', vencidos: 'LAPSED' }
const stateOf = (params: URLSearchParams) => SHOW[params.get('ver') ?? '']

export const loader = ({ request }: LoaderFunctionArgs) => findSignups(stateOf(new URL(request.url).searchParams), undefined, request.signal)

const columns: Column<Signup>[] = [
  {
    header: 'Gimnasio',
    cell: (signup) => (
      <span className="flex flex-col">
        <span>{signup.gymName}</span>
        <span className="text-xs font-normal text-muted-ink">{signup.slug}</span>
      </span>
    ),
  },
  { header: 'Estado', cell: (signup) => (signup.stuck ? <StatusBadge tone="warning">Atascado</StatusBadge> : <StatusBadge tone={STATE[signup.state][0]}>{STATE[signup.state][1]}</StatusBadge>) },
  { header: 'Paso', cell: (signup) => (signup.state === 'SETTING_UP' || signup.state === 'FAILED' ? doing(signup.step) : '—') },
  { header: 'Se registró', cell: (signup) => <When value={signup.createdAt} /> },
]

export function Component() {
  const page = useLoaderData<typeof loader>()
  const [params, setParams] = useSearchParams()
  const searching = useNavigation().state === 'loading'
  const state = stateOf(params)
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => findSignups(state, cursor))
  return (
    <>
      <PageHeader title="Registros" description="Los gimnasios que se están uniendo a Virtue, del más nuevo al más antiguo." />
      <label className="flex flex-col gap-1.5 self-start text-sm font-medium">
        Mostrar
        <select
          defaultValue={params.get('ver') ?? ''}
          onChange={(event) => setParams(event.target.value ? { ver: event.target.value } : {})}
          className="h-control self-start rounded-md border border-line-strong bg-surface px-3 font-normal"
        >
          <option value="">Necesitan atención</option>
          <option value="todos">Todos</option>
          <option value="por-confirmar">Por confirmar</option>
          <option value="creandose">Creándose</option>
          <option value="fallidos">Fallaron</option>
          <option value="listos">Listos</option>
          <option value="vencidos">Vencieron sin confirmar</option>
        </select>
      </label>
      {rows.length > 0 ? (
        <div aria-busy={searching} className={searching ? 'opacity-60 transition-opacity' : undefined}>
          <DataList label="Registros" rows={rows} columns={columns} rowKey={(signup) => signup.id} rowHref={(signup) => `/registros/${signup.id}`} onLoadMore={loadMore} loadingMore={loading} />
        </div>
      ) : state === undefined ? (
        <EmptyState title="Ningún registro necesita atención" text="Aquí aparecen los que fallaron en los últimos 30 días y los que dejaron de avanzar." />
      ) : (
        <EmptyState title="Ningún registro así" text="Cambia lo que se muestra para ver los demás." />
      )}
    </>
  )
}
