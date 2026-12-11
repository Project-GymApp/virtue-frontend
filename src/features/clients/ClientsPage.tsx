import { useEffect, useRef, useState } from 'react'
import { Form, useLoaderData, useNavigation, useRevalidator, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { MagnifyingGlassIcon, PlusIcon } from '@phosphor-icons/react'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, Skeleton, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { searchText } from '@/lib/searchText'
import { useShellData, type Branch } from '@/shell/gymContext'
import { findClients, type ClientSummary, type Page, type Status } from './api'

// `/clientes` (US2-1, SC-003). Filters live in the address; the search text never does: it may be a
// document number or an email (FR-006), so it stays in this tab's sessionStorage.

const STATUS: Record<string, Status> = { activos: 'ACTIVE', inactivos: 'INACTIVE' }
const SEARCH_DELAY_MS = 250

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const text = searchText.get('clients')
  const page = await findClients(
    { text, status: STATUS[url.searchParams.get('estado') ?? ''], branchId: url.searchParams.get('sede') ?? undefined },
    request.signal,
  )
  return { text, page }
}

function useMorePages(first: Page<ClientSummary>, filters: () => Parameters<typeof findClients>[0]) {
  const [more, setMore] = useState<{ after: Page<ClientSummary>; items: ClientSummary[]; nextCursor: string | null }>()
  const [loading, setLoading] = useState(false)
  const current = more?.after === first ? more : undefined // a new search starts over
  const rows = current ? [...first.items, ...current.items] : first.items
  const nextCursor = current ? current.nextCursor : first.nextCursor

  const loadMore = async () => {
    if (!nextCursor) return
    setLoading(true)
    try {
      const page = await findClients({ ...filters(), cursor: nextCursor })
      setMore({ after: first, items: [...(current?.items ?? []), ...page.items], nextCursor: page.nextCursor })
    } finally {
      setLoading(false)
    }
  }
  return { rows, loadMore: nextCursor ? loadMore : undefined, loading }
}

function clientColumns(branches: Branch[]): Column<ClientSummary>[] {
  const branchName = (id: string | null) => branches.find((b) => b.branchId === id)?.name ?? (id ? 'Sede cerrada' : 'Sin sede principal')
  return [
    {
      header: 'Cliente',
      cell: (client) => (
        <span className="flex flex-col">
          <span>{client.displayName}</span>
          <span className="figures text-xs font-normal text-muted-ink">{client.documentNumber}</span>
        </span>
      ),
    },
    ...(branches.length > 0 ? [{ header: 'Sede principal', cell: (client: ClientSummary) => branchName(client.mainBranchId) }] : []),
    { header: 'Contacto', cell: (client) => client.phone ?? client.email ?? '—' },
    {
      header: 'Estado',
      cell: (client) => <StatusBadge tone={client.status === 'ACTIVE' ? 'positive' : 'neutral'}>{client.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</StatusBadge>,
    },
  ]
}

export function Component() {
  const { text, page } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const [params] = useSearchParams()
  const revalidator = useRevalidator()
  const submit = useSubmit()
  const navigation = useNavigation()
  const [typed, setTyped] = useState(text)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const status = params.get('estado') ?? ''
  const branch = params.get('sede') ?? ''
  const filtered = status !== '' || branch !== ''
  const searching = revalidator.state === 'loading' || navigation.state === 'loading'

  // The side bar's search writes the text and comes here: show what it wrote.
  const [shownText, setShownText] = useState(text)
  if (text !== shownText) {
    setShownText(text)
    if (text !== typed.trim()) setTyped(text)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const search = (value: string) => {
    setTyped(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      searchText.set('clients', value.trim())
      void revalidator.revalidate()
    }, SEARCH_DELAY_MS)
  }

  const { rows, loadMore, loading } = useMorePages(page, () => ({
    text,
    status: STATUS[status],
    branchId: branch || undefined,
  }))

  const columns = clientColumns(branches)

  const register = (
    <Action to="/clientes/nuevo">
      <PlusIcon aria-hidden="true" />
      Registrar cliente
    </Action>
  )

  return (
    <>
      <PageHeader title="Clientes" actions={register} />

      <div className="flex flex-wrap items-end gap-3">
        <search className="min-w-64 flex-1">
          <label htmlFor="buscar-clientes" className="text-sm font-medium">
            Buscar
          </label>
          <div className="mt-1.5 flex h-control items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pine">
            <MagnifyingGlassIcon aria-hidden="true" className="size-5 flex-none text-muted-ink" />
            <input
              id="buscar-clientes"
              type="search"
              value={typed}
              onChange={(event) => search(event.target.value)}
              placeholder="Nombre, documento o correo"
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent outline-none"
            />
          </div>
        </search>
        <Form
          className="flex flex-wrap items-end gap-3"
          onChange={(event) => {
            // "Todos" and "Todas" are no filter: nothing in the address.
            const filters = new FormData(event.currentTarget)
            for (const [name, value] of [...filters]) if (value === '') filters.delete(name)
            void submit(filters)
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Estado
            <select name="estado" defaultValue={status} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal">
              <option value="">Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </label>
          {branches.length > 1 && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Sede principal
              <select name="sede" defaultValue={branch} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal">
                <option value="">Todas</option>
                {branches.map((b) => (
                  <option key={b.branchId} value={b.branchId}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <noscript>
            <Button type="submit">Filtrar</Button>
          </noscript>
        </Form>
      </div>

      {searching && rows.length === 0 ? (
        <Skeleton label="Buscando clientes" />
      ) : rows.length > 0 ? (
        <div aria-busy={searching} className={searching ? 'opacity-60 transition-opacity' : undefined}>
          <DataList
            label="Clientes"
            rows={rows}
            columns={columns}
            rowKey={(client) => client.clientId}
            rowHref={(client) => `/clientes/${client.clientId}`}
            onLoadMore={loadMore}
            loadingMore={loading}
          />
        </div>
      ) : text || filtered ? (
        <EmptyState
          title={text ? `Ningún cliente coincide con «${text}»` : 'Ningún cliente con estos filtros'}
          text="Revisa cómo lo escribiste, busca por el número de documento completo o quita los filtros."
          action={
            filtered ? (
              <Button variant="outline" asChild>
                <a href="/clientes">Quitar filtros</a>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <EmptyState title="Aún no hay clientes" text="Registra el primero para venderle una membresía." action={register} />
      )}
    </>
  )
}
