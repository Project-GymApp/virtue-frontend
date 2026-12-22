import { useEffect, useRef } from 'react'
import { Form, Link, useLoaderData, useNavigation, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { useMorePages } from '@/lib/useMorePages'
import { listPlans } from '../plans/api'
import { When } from '../values'
import { findGyms, type Filters, type GymPage, type GymRow, type GymStatus } from './api'
import { CAUSE, PERIOD, STATUS } from './words'

// `/gimnasios`: every gym, newest first. The search and the filters live in the address, so a list can be
// kept or shared; a gym's name is public.

const BY_STATUS: Record<string, GymStatus> = { activos: 'ACTIVE', suspendidos: 'SUSPENDED', preparacion: 'PROVISIONING' }
const SEARCH_DELAY_MS = 250

const filtersOf = (params: URLSearchParams): Filters => ({
  text: (params.get('buscar') ?? '').trim(),
  status: BY_STATUS[params.get('estado') ?? ''],
  planId: params.get('plan') || undefined,
})

export async function loader({ request }: LoaderFunctionArgs) {
  const filters = filtersOf(new URL(request.url).searchParams)
  const [plans, page] = await Promise.all([listPlans(request.signal).catch(() => null), findGyms(filters, undefined, request.signal)])
  return { plans, page, filters }
}

function plan({ subscription }: GymRow) {
  if (subscription === undefined) return <span className="text-warning-ink">Plan no disponible ahora</span>
  if (subscription === null) return 'Sin suscripción'
  return subscription.state === 'CANCELLED' ? `${subscription.plan.name} (cancelada)` : `${subscription.plan.name}, ${PERIOD[subscription.period]}`
}

const columns: Column<GymRow>[] = [
  {
    header: 'Gimnasio',
    cell: (gym) => (
      <span className="flex flex-col">
        <span>{gym.name}</span>
        <span className="text-xs font-normal text-muted-ink">{gym.slug}</span>
      </span>
    ),
  },
  {
    header: 'Estado',
    cell: (gym) => (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge tone={STATUS[gym.status][0]}>{STATUS[gym.status][1]}</StatusBadge>
        {gym.openCauses.length > 0 && <span className="text-xs text-muted-ink">{gym.openCauses.map((cause) => CAUSE[cause]).join('. ')}</span>}
      </span>
    ),
  },
  { header: 'Plan', cell: plan },
  { header: 'Se registró', cell: (gym) => <When value={gym.createdAt} /> },
]

const NONE: GymPage = { items: [], nextCursor: null }
const select = 'h-control rounded-md border border-line-strong bg-surface px-3 font-normal'

export function Component() {
  const { plans, page, filters } = useLoaderData<typeof loader>()
  const [params] = useSearchParams()
  const submit = useSubmit()
  const searching = useNavigation().state === 'loading'
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const { rows, loadMore, loading } = useMorePages(page ?? NONE, async (cursor) => (await findGyms(filters, { cursor, planGyms: page?.planGyms })) ?? NONE)
  const filtered = Boolean(filters.text || filters.status || filters.planId)

  // An empty field is no filter: nothing in the address.
  const apply = () => {
    if (!form.current) return
    const chosen = new FormData(form.current)
    for (const [name, value] of [...chosen]) if (String(value).trim() === '') chosen.delete(name)
    void submit(chosen, { replace: true })
  }

  return (
    <>
      <PageHeader title="Gimnasios" description="Todos los que se han registrado, del más nuevo al más antiguo." />
      <search>
        <Form
          ref={form}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            clearTimeout(timer.current)
            apply()
          }}
        >
          <div className="min-w-64 flex-1">
            <label htmlFor="buscar-gimnasios" className="text-sm font-medium">
              Buscar
            </label>
            <div className="mt-1.5 flex h-control items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pine">
              <MagnifyingGlassIcon aria-hidden="true" className="size-5 flex-none text-muted-ink" />
              <input
                id="buscar-gimnasios"
                name="buscar"
                type="search"
                maxLength={120}
                defaultValue={params.get('buscar') ?? ''}
                onChange={() => {
                  clearTimeout(timer.current)
                  timer.current = setTimeout(apply, SEARCH_DELAY_MS)
                }}
                placeholder="Nombre o código corto"
                autoComplete="off"
                className="h-full min-w-0 flex-1 bg-transparent outline-none"
              />
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Estado
            <select name="estado" defaultValue={params.get('estado') ?? ''} onChange={apply} className={select}>
              <option value="">Todos</option>
              <option value="activos">Activos</option>
              <option value="suspendidos">Suspendidos</option>
              <option value="preparacion">En preparación</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Plan
            <select name="plan" defaultValue={params.get('plan') ?? ''} onChange={apply} className={`${select} max-w-64`}>
              <option value="">Todos</option>
              {/* The list of plans did not come: the one filtered by keeps its place. */}
              {!plans && filters.planId && <option value={filters.planId}>El plan elegido</option>}
              {plans?.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </Form>
      </search>

      {page?.planGyms?.truncated && <p className="text-sm text-muted-ink">El plan tiene más de 5.000 gimnasios. Aquí solo se buscan 5.000.</p>}
      {page === null ? (
        <Unavailable what="Filtro por plan" detail="No sabemos qué gimnasios tienen ese plan, así que no podemos filtrar por él. Intenta de nuevo en un momento o quita el filtro." />
      ) : rows.length > 0 ? (
        <div aria-busy={searching} className={searching ? 'opacity-60 transition-opacity' : undefined}>
          <DataList label="Gimnasios" rows={rows} columns={columns} rowKey={(gym) => gym.tenantId} rowHref={(gym) => `/gimnasios/${gym.tenantId}`} onLoadMore={loadMore} loadingMore={loading} />
        </div>
      ) : filtered ? (
        <EmptyState
          title={filters.text ? `Ningún gimnasio coincide con «${filters.text}»` : 'Ningún gimnasio con estos filtros'}
          text="Revisa cómo lo escribiste o quita los filtros."
          action={
            <Button variant="outline" asChild>
              <Link to="/gimnasios" reloadDocument className="no-underline">
                Quitar filtros
              </Link>
            </Button>
          }
        />
      ) : (
        <EmptyState title="Aún no hay gimnasios" text="Cuando alguien registre el suyo en el sitio, aparecerá aquí." />
      )}
    </>
  )
}
