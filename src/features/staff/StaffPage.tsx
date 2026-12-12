import { useEffect, useRef, useState } from 'react'
import { Form, useLoaderData, useNavigation, useRevalidator, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { MagnifyingGlassIcon, PlusIcon } from '@phosphor-icons/react'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, Skeleton, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { searchText } from '@/lib/searchText'
import { useMorePages } from '@/lib/useMorePages'
import { useShellData, type Branch } from '@/shell/gymContext'
import { findStaff, type Employee, type Status } from './api'

// `/personal` (FR-050): who works at the gym. As with clients, the search text may be a document or
// an email, so it stays in this tab's sessionStorage, never in the address.

const STATUS: Record<string, Status> = { activos: 'ACTIVE', inactivos: 'INACTIVE' }
const SEARCH_DELAY_MS = 250

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const text = searchText.get('staff')
  const page = await findStaff({ text, status: STATUS[url.searchParams.get('estado') ?? 'activos'], branchId: url.searchParams.get('sede') ?? undefined }, request.signal)
  return { text, page }
}

function staffColumns(branches: Branch[]): Column<Employee>[] {
  const branchName = (id: string | null) => branches.find((b) => b.branchId === id)?.name ?? (id ? 'Sede cerrada' : 'Sin sede principal')
  return [
    {
      header: 'Nombre',
      cell: (e) => (
        <span className="flex flex-col">
          <span>
            {e.firstName} {e.lastName}
          </span>
          {e.email && <span className="text-xs font-normal text-muted-ink">{e.email}</span>}
        </span>
      ),
    },
    { header: 'Cargo', cell: (e) => e.positionName ?? '—' },
    ...(branches.length > 0 ? [{ header: 'Sede principal', cell: (e: Employee) => branchName(e.mainBranchId) }] : []),
    {
      header: 'Estado',
      cell: (e) => <StatusBadge tone={e.status === 'ACTIVE' ? 'positive' : 'neutral'}>{e.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</StatusBadge>,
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
  const status = params.get('estado') ?? 'activos'
  const branch = params.get('sede') ?? ''
  const searching = revalidator.state === 'loading' || navigation.state === 'loading'
  useEffect(() => () => clearTimeout(timer.current), [])

  const search = (value: string) => {
    setTyped(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      searchText.set('staff', value.trim())
      void revalidator.revalidate()
    }, SEARCH_DELAY_MS)
  }

  const { rows, loadMore, loading } = useMorePages(page, (cursor) => findStaff({ text, status: STATUS[status], branchId: branch || undefined, cursor }))
  const columns = staffColumns(branches)

  const register = (
    <Action to="/personal/nuevo" needs={{ all: ['staff.create'] }}>
      <PlusIcon aria-hidden="true" />
      Registrar empleado
    </Action>
  )

  return (
    <>
      <PageHeader title="Personal" description="Quién trabaja en el gimnasio y quién puede entrar a Virtue." actions={register} />

      <div className="flex flex-wrap items-end gap-3">
        <search className="min-w-64 flex-1">
          <label htmlFor="buscar-personal" className="text-sm font-medium">
            Buscar
          </label>
          <div className="mt-1.5 flex h-control items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pine">
            <MagnifyingGlassIcon aria-hidden="true" className="size-5 flex-none text-muted-ink" />
            <input
              id="buscar-personal"
              type="search"
              value={typed}
              onChange={(event) => search(event.target.value)}
              placeholder="Nombre, documento o correo"
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent outline-none"
            />
          </div>
        </search>
        <Form className="flex flex-wrap items-end gap-3" onChange={(event) => void submit(event.currentTarget)}>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Estado
            <select name="estado" defaultValue={status} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal">
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
              <option value="todos">Todos</option>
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
        <Skeleton label="Buscando empleados" />
      ) : rows.length > 0 ? (
        <div aria-busy={searching} className={searching ? 'opacity-60 transition-opacity' : undefined}>
          <DataList
            label="Personal"
            rows={rows}
            columns={columns}
            rowKey={(e) => e.staffId}
            rowHref={(e) => `/personal/${e.staffId}`}
            onLoadMore={loadMore}
            loadingMore={loading}
          />
        </div>
      ) : (
        <EmptyState
          title={text ? `Ningún empleado coincide con «${text}»` : 'Ningún empleado con estos filtros'}
          text="Revisa cómo lo escribiste, busca por el número de documento completo o cambia los filtros."
        />
      )}
    </>
  )
}
