import { useState } from 'react'
import { Link, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { TextAreaField } from '@/components/fields'
import { FormDialog } from '@/components/FormDialog'
import { EmptyState, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { withClientNames } from '@/features/clients/api'
import { resolveUnsold, unsoldPayments, type UnsoldPayment, type UnsoldReason } from '@/features/sales/api'
import { outcome, text } from '@/lib/forms'
import { useMorePages } from '@/lib/useMorePages'

const REASONS: Record<UnsoldReason, string> = {
  'amount-mismatch': 'El valor pagado no es el del pedido.',
  'already-sold': 'Ese pedido ya se había vendido con otro pago.',
  'sold-at-desk': 'Ya se le había vendido en la recepción.',
  'renewal-pending': 'Tiene una renovación a cuenta sin pagar.',
  'client-inactive': 'El cliente está inactivo.',
  'order-closed': 'El pedido ya estaba cerrado.',
}

const load = (resolved: boolean, cursor?: string) => unsoldPayments({ resolved, limit: 20, cursor }).then(withClientNames)

export async function loader({ request }: LoaderFunctionArgs) {
  const resolved = new URL(request.url).searchParams.has('resueltos')
  return { resolved, page: await load(resolved) }
}

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  return outcome(() => resolveUnsold(text(form, 'id'), text(form, 'resolution')), {
    types: { 'already-resolved': 'Otra persona ya lo marcó como resuelto. Cierra y recarga la lista.' },
    fields: { resolution: 'Cuenta en pocas palabras qué se hizo, entre 3 y 300 letras.' },
  })
}

type Row = UnsoldPayment & { clientName?: string }

function columnsFor(resolve: (row: Row) => void): Column<Row>[] {
  return [
    {
      header: 'Cliente',
      cell: (p) => (
        <span className="flex flex-col">
          <Link to={`/clientes/${p.clientId}`} className="font-medium">
            {p.clientName ?? 'Cliente'}
          </Link>
          <span className="text-xs font-normal text-muted-ink">{p.planName}</span>
        </span>
      ),
    },
    { header: 'Valor', cell: (p) => <Money amount={p.amount} currency={p.currency} />, figures: true },
    {
      header: 'Pago',
      cell: (p) => (
        <span className="flex flex-col">
          <DateText value={p.approvedAt} withTime />
          <span className="text-xs text-muted-ink">
            {p.means && `${p.means}. `}Referencia {p.reference}
          </span>
        </span>
      ),
    },
    {
      header: 'Por qué no hay venta',
      cell: (p) => (
        <span className="flex flex-col">
          <span>{REASONS[p.reason]}</span>
          {p.resolvedAt && (
            <span className="text-xs text-muted-ink">
              Resuelto el <DateText value={p.resolvedAt} />: {p.resolution}
            </span>
          )}
        </span>
      ),
    },
    {
      header: 'Acciones',
      action: true,
      cell: (p) =>
        p.resolvedAt ? null : (
          <Button variant="outline" onClick={() => resolve(p)}>
            Marcar como resuelto
          </Button>
        ),
    },
  ]
}

export function Component() {
  const { resolved, page } = useLoaderData<typeof loader>()
  const [, setParams] = useSearchParams()
  const [resolving, setResolving] = useState<Row | null>(null)
  const { rows, loadMore, loading } = useMorePages<Row>(page, (cursor) => load(resolved, cursor))
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/pagos">Pagos</Link> / Sin venta
      </nav>
      <PageHeader
        title="Pagos en línea sin venta"
        description="Dinero que un cliente pagó en la web y no se pudo convertir en una membresía. No cuenta como ingreso. Devuélvelo o véndele, y márcalo como resuelto."
        actions={
          <Button variant="outline" onClick={() => setParams(resolved ? {} : { resueltos: '1' })}>
            {resolved ? 'Ver los pendientes' : 'Ver los resueltos'}
          </Button>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title={resolved ? 'Ninguno resuelto todavía' : 'Ningún pago sin venta'} text={resolved ? 'Aquí quedan los que alguien marque como resueltos.' : 'Todo lo pagado en línea tiene su membresía.'} />
      ) : (
        <DataList label="Pagos en línea sin venta" rows={rows} columns={columnsFor(setResolving)} rowKey={(p) => p.onlinePaymentId} onLoadMore={loadMore} loadingMore={loading} />
      )}
      {resolving && (
        <FormDialog title={`Resolver el pago de ${resolving.clientName ?? 'cliente'}`} submitLabel="Marcar como resuelto" onClose={() => setResolving(null)}>
          {(refusal) => (
            <>
              <p>
                <Money amount={resolving.amount} currency={resolving.currency} />, referencia {resolving.reference}. Virtue no devuelve el dinero: anota lo que hizo el gimnasio.
              </p>
              <input type="hidden" name="id" value={resolving.onlinePaymentId} />
              <TextAreaField name="resolution" label="Qué se hizo (obligatorio)" required minLength={3} maxLength={300} rows={3} error={refusal?.fields.resolution} />
            </>
          )}
        </FormDialog>
      )}
    </>
  )
}
