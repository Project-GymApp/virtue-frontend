import type { ReactNode } from 'react'
import { Form, Link, redirect, useLoaderData, useLocation, useNavigation, useSearchParams, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { useMorePages } from '@/lib/useMorePages'
import { screenFor } from '@/routes'
import { useCan } from '@/session/can'
import { useShellData } from '@/shell/gymContext'
import { report, requestExport, type Amount, type BranchLine, type ClientLine, type Filters, type PaymentLine, type PlanLine, type Report, type ReportKind } from './api'

// `/reportes/{pagos,membresias,clientes,sedes}` (US5-3, US5-4): one screen for the four reports, filters
// in the address, the service's totals, and "Exportar" to a file that is made in the background.

const KINDS: Record<string, { kind: ReportKind; title: string }> = {
  pagos: { kind: 'PAYMENTS', title: 'Pagos' },
  membresias: { kind: 'MEMBERSHIPS', title: 'Membresías' },
  clientes: { kind: 'CLIENTS', title: 'Clientes' },
  sedes: { kind: 'BRANCHES', title: 'Sedes' },
}

const kindOf = (url: URL) => KINDS[url.pathname.split('/').pop() ?? ''] ?? KINDS.pagos

function filtersOf(url: URL, kind: ReportKind): Filters {
  const p = (name: string) => url.searchParams.get(name) || undefined
  if (kind === 'CLIENTS') return { status: p('estado') as Filters['status'], mainBranchId: p('sede') }
  return { from: p('desde'), to: p('hasta'), branchId: kind === 'BRANCHES' ? undefined : p('sede') }
}

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const { kind } = kindOf(url)
  const filters = filtersOf(url, kind)
  return { kind, filters, data: await report<unknown>(kind, filters) }
}

export async function action({ request }: ActionFunctionArgs) {
  const url = new URL(request.url)
  const { kind } = kindOf(url)
  const format = (await request.formData()).get('format') === 'PDF' ? 'PDF' : 'XLSX'
  await requestExport(kind, format, filtersOf(url, kind))
  return redirect('/exportaciones')
}

const clientName = (row: { clientId: string; clientName?: string | null; name?: string | null }) => row.clientName ?? row.name ?? row.clientId.slice(0, 8)
const amounts = (list: Amount[]) =>
  list.length === 0 ? <Money amount={0} /> : list.map((a) => <Money key={a.currency} amount={a.total} currency={a.currency} />)

const PAYMENTS: Column<PaymentLine>[] = [
  { header: 'Cliente', cell: (r) => <Link to={`/clientes/${r.clientId}`}>{clientName(r)}</Link> },
  { header: 'Fecha', cell: (r) => <DateText value={r.paidAt} withTime /> },
  { header: 'Recibo', cell: (r) => `R-${String(r.receiptNumber).padStart(6, '0')}`, figures: true },
  { header: 'Forma de pago', cell: (r) => r.paymentMethodName },
  { header: 'Sede', cell: (r) => r.branchName ?? '—' },
  { header: 'Atendió', cell: (r) => r.staffName ?? '—' },
  { header: 'Valor', cell: (r) => <Money amount={r.amount} currency={r.currency} />, figures: true },
]
const PLANS: Column<PlanLine>[] = [
  { header: 'Plan', cell: (r) => r.planName },
  { header: 'Inscripciones', cell: (r) => r.enrollments, figures: true },
  { header: 'Renovaciones', cell: (r) => r.renewals, figures: true },
  { header: 'Terminadas', cell: (r) => r.ended, figures: true },
  { header: 'Vencidas', cell: (r) => r.expired, figures: true },
]
const CLIENTS: Column<ClientLine>[] = [
  { header: 'Cliente', cell: (r) => <Link to={`/clientes/${r.clientId}`}>{clientName(r)}</Link> },
  { header: 'Estado', cell: (r) => <StatusBadge tone={r.status === 'ACTIVE' ? 'positive' : 'neutral'}>{r.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</StatusBadge> },
  { header: 'Sede principal', cell: (r) => r.mainBranchName ?? '—' },
  { header: 'Registro', cell: (r) => <DateText value={r.registrationDate} /> },
  {
    header: 'Membresía',
    cell: (r) =>
      r.activeMembership ? (
        <>
          {r.activeMembership.planName}, vence <DateText value={r.activeMembership.endsAt} />
        </>
      ) : (
        'Sin membresía vigente'
      ),
  },
]
const BRANCHES: Column<BranchLine>[] = [
  { header: 'Sede', cell: (r) => r.name ?? 'Sin sede' },
  { header: 'Clientes activos', cell: (r) => r.activeClients, figures: true },
  { header: 'Inscripciones nuevas', cell: (r) => r.newEnrollments, figures: true },
  { header: 'Ingresos', cell: (r) => <span className="flex flex-col">{amounts(r.revenue)}</span>, figures: true },
]

function Rows({ kind, filters, data }: { kind: ReportKind; filters: Filters; data: Report<unknown> }) {
  const { rows, loadMore, loading } = useMorePages({ items: data.rows, nextCursor: data.nextCursor ?? null }, async (cursor) => {
    const next = await report<unknown>(kind, filters, cursor)
    return { items: next.rows, nextCursor: next.nextCursor ?? null }
  })
  if (rows.length === 0) return <EmptyState title="Nada que mostrar con estos filtros" text="Cambia el periodo o quita los filtros." />
  const paging = { onLoadMore: loadMore, loadingMore: loading }
  if (kind === 'PAYMENTS') return <DataList label="Pagos" rows={rows as PaymentLine[]} columns={PAYMENTS} rowKey={(r) => String(r.receiptNumber)} {...paging} />
  if (kind === 'MEMBERSHIPS') return <DataList label="Membresías por plan" rows={rows as PlanLine[]} columns={PLANS} rowKey={(r) => r.planName} {...paging} />
  if (kind === 'CLIENTS') return <DataList label="Clientes" rows={rows as ClientLine[]} columns={CLIENTS} rowKey={(r) => r.clientId} {...paging} />
  return <DataList label="Sedes" rows={rows as BranchLine[]} columns={BRANCHES} rowKey={(r) => r.branchId ?? 'sin-sede'} {...paging} />
}

function Totals({ data }: { data: Report<unknown> }) {
  if (!data.totals) return null
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-col">
        <dt className="text-sm text-muted-ink">Total</dt>
        <dd className="text-2xl font-semibold">{amounts(data.totals.all)}</dd>
      </div>
      {data.totals.byMethod?.map((m) => (
        <div key={`${m.key}${m.currency}`} className="flex flex-col">
          <dt className="text-sm text-muted-ink">{m.key}</dt>
          <dd className="text-lg">
            <Money amount={m.total} currency={m.currency} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  )
}

export function Component() {
  const { kind, filters, data } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const submit = useSubmit()
  const navigation = useNavigation()
  const can = useCan()
  const exporting = navigation.state === 'submitting'
  const input = 'h-control rounded-md border border-line-strong bg-surface px-3 font-normal'

  return (
    <>
      <PageHeader
        title="Reportes"
        actions={
          <Form method="post" className="flex gap-2">
            <Button type="submit" name="format" value="XLSX" variant="outline" disabled={exporting}>
              {exporting ? <Loader label="Pidiendo" tone="light" /> : 'Exportar Excel'}
            </Button>
            <Button type="submit" name="format" value="PDF" variant="outline" disabled={exporting}>
              Exportar PDF
            </Button>
          </Form>
        }
      />
      <nav aria-label="Reportes" className="flex flex-wrap gap-1 border-b border-line">
        {Object.entries(KINDS)
          .filter(([slug]) => can(screenFor(`/reportes/${slug}`)?.needs))
          .map(([slug, { title }]) => (
            <Link
              key={slug}
              to={`/reportes/${slug}`}
              aria-current={pathname === `/reportes/${slug}` ? 'page' : undefined}
              className="-mb-px border-b-2 border-transparent px-3 py-2 font-medium text-muted-ink no-underline aria-[current=page]:border-pine aria-[current=page]:text-ink"
            >
              {title}
            </Link>
          ))}
      </nav>

      <Form
        key={`filtros-${kind}`}
        className="flex flex-wrap items-end gap-3"
        onChange={(event) => {
          const form = new FormData(event.currentTarget)
          for (const [name, value] of [...form]) if (value === '') form.delete(name)
          void submit(form, { replace: true })
        }}
      >
        {kind === 'CLIENTS' ? (
          <Field label="Estado">
            <select name="estado" defaultValue={params.get('estado') ?? ''} className={input}>
              <option value="">Todos</option>
              <option value="ACTIVE">Activos</option>
              <option value="INACTIVE">Inactivos</option>
            </select>
          </Field>
        ) : (
          <>
            <Field label="Desde">
              <input type="date" name="desde" defaultValue={filters.from ?? data.period?.from} className={input} />
            </Field>
            <Field label="Hasta">
              <input type="date" name="hasta" defaultValue={filters.to ?? data.period?.to} className={input} />
            </Field>
          </>
        )}
        {kind !== 'BRANCHES' && branches.length > 1 && (
          <Field label={kind === 'CLIENTS' ? 'Sede principal' : 'Sede'}>
            <select name="sede" defaultValue={params.get('sede') ?? ''} className={input}>
              <option value="">Todas las sedes</option>
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <noscript>
          <Button type="submit">Ver</Button>
        </noscript>
      </Form>

      {data.namesAvailable === false && (
        <p role="note" className="rounded-lg bg-warning px-4 py-3 text-sm text-warning-ink">
          Los nombres de los clientes no están disponibles ahora; se muestran sus identificadores.
        </p>
      )}
      <Totals data={data} />
      <Rows key={`filas-${kind}?${params.toString()}`} kind={kind} filters={filters} data={data} />
      {data.endingSoon && data.endingSoon.length > 0 && (
        <section aria-labelledby="por-vencer" className="flex flex-col gap-2">
          <h2 id="por-vencer" className="text-lg">
            Por vencer
          </h2>
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface px-5">
            {data.endingSoon.map((m) => (
              <li key={m.membershipId} className="flex justify-between gap-3 py-2">
                <Link to={`/clientes/${m.clientId}`}>{clientName(m)}</Link>
                <DateText value={m.endsAt} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
