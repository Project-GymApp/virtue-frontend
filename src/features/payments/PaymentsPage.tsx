import { Form, Link, useLoaderData, useNavigation, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { withClientNames } from '@/features/clients/api'
import { payments, paymentMethods, unsoldPayments, type PaymentRow } from '@/features/sales/api'
import { addDays, dayStart, todayIn } from '@/lib/format'
import { useMorePages } from '@/lib/useMorePages'
import { getSession } from '@/session/session'
import { loadGymContext } from '@/shell/gymContext'

async function filtersFrom(url: URL) {
  const { timezone } = await loadGymContext()
  const today = todayIn(timezone)
  const from = url.searchParams.get('desde') || today
  const to = url.searchParams.get('hasta') || today
  return {
    shown: { from, to },
    query: {
      from: dayStart(from, timezone),
      to: dayStart(addDays(to, 1), timezone),
      clientId: url.searchParams.get('cliente') || undefined,
      paymentMethodId: url.searchParams.get('forma') || undefined,
      staffId: url.searchParams.get('atendio') === 'yo' ? getSession().claims?.staff : undefined,
    },
  }
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { shown, query } = await filtersFrom(new URL(request.url))
  const [page, methods, unsold] = await Promise.all([
    payments(query).then(withClientNames),
    paymentMethods(),
    unsoldPayments({ resolved: false, limit: 1 }).then(
      ({ total }) => total,
      () => 0,
    ),
  ])
  return { shown, query, page, methods, unsold }
}

type Row = PaymentRow & { clientName?: string }

const COLUMNS: Column<Row>[] = [
  { header: 'Cliente', cell: (p) => p.clientName ?? 'Cliente' },
  { header: 'Fecha', cell: (p) => <DateText value={p.paidAt} withTime /> },
  { header: 'Recibo', cell: (p) => `R-${String(p.receiptNumber).padStart(6, '0')}`, figures: true },
  { header: 'Forma de pago', cell: (p) => (p.online && p.means ? `${p.paymentMethodName} con ${p.means}` : p.paymentMethodName) },
  { header: 'Valor', cell: (p) => <Money amount={p.amount} currency={p.currency} />, figures: true },
]

export function Component() {
  const { shown, query, page, methods, unsold } = useLoaderData<typeof loader>()
  const [params] = useSearchParams()
  const submit = useSubmit()
  const navigation = useNavigation()
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => payments({ ...query, cursor }).then(withClientNames))
  const total = rows.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0) / 100

  return (
    <>
      <PageHeader title="Pagos" description={page.nextCursor ? undefined : <>Total del periodo: <Money amount={total} /></>} />
      {unsold > 0 ? (
        <p className="rounded-xl bg-warning px-5 py-4 text-warning-ink">
          {unsold === 1 ? 'Hay 1 pago en línea sin venta.' : `Hay ${unsold} pagos en línea sin venta.`}{' '}
          <Link to="/pagos/sin-venta" className="font-semibold text-warning-ink">
            Revisarlos
          </Link>
        </p>
      ) : (
        <Link to="/pagos/sin-venta" className="self-start text-sm">
          Pagos en línea sin venta
        </Link>
      )}
      <Form
        className="flex flex-wrap items-end gap-3"
        onChange={(event) => {
          const filters = new FormData(event.currentTarget)
          for (const [name, value] of [...filters]) if (value === '') filters.delete(name)
          void submit(filters, { replace: true })
        }}
      >
        {params.get('cliente') && <input type="hidden" name="cliente" value={params.get('cliente') ?? ''} />}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Desde
          <input type="date" name="desde" defaultValue={shown.from} max={shown.to} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Hasta
          <input type="date" name="hasta" defaultValue={shown.to} min={shown.from} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Forma de pago
          <select name="forma" defaultValue={params.get('forma') ?? ''} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal">
            <option value="">Todas</option>
            {methods.map((m) => (
              <option key={m.paymentMethodId} value={m.paymentMethodId}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Atendió
          <select name="atendio" defaultValue={params.get('atendio') ?? ''} className="h-control rounded-md border border-line-strong bg-surface px-3 font-normal">
            <option value="">Cualquiera</option>
            <option value="yo">Yo</option>
          </select>
        </label>
        <noscript>
          <Button type="submit">Filtrar</Button>
        </noscript>
      </Form>
      {rows.length === 0 ? (
        <EmptyState title="Ningún pago en este periodo" text="Cambia las fechas o quita los filtros." />
      ) : (
        <div aria-busy={navigation.state === 'loading'}>
          <DataList
            label="Pagos"
            rows={rows}
            rowKey={(p) => p.paymentId}
            rowHref={(p) => `/pagos/${p.paymentId}/recibo`}
            onLoadMore={loadMore}
            loadingMore={loading}
            columns={COLUMNS}
          />
        </div>
      )}
    </>
  )
}
