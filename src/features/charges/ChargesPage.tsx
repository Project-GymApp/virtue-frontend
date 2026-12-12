import { useState, type FormEvent } from 'react'
import { Form, Link, useLoaderData, useRevalidator, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { Dialog } from '@/components/Dialog'
import { FormMessage, TextAreaField } from '@/components/fields'
import { EmptyState, Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { withClientNames } from '@/features/clients/api'
import { charges, voidCharge, type ChargeRow } from '@/features/sales/api'
import { formRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useMorePages } from '@/lib/useMorePages'

// `/cobros` (FR-034, FR-035): outstanding charges, overdue first; each one collected from the client's
// "Cobrar" or voided with a reason.

export async function loader({ request }: LoaderFunctionArgs) {
  const overdueOnly = new URL(request.url).searchParams.get('vencidos') === 'si'
  return { overdueOnly, page: await charges({ overdueOnly }).then(withClientNames) }
}

type Row = ChargeRow & { clientName?: string }

function VoidDialog({ charge, onClose }: { charge: Row | null; onClose: (voided: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!charge) return
    setBusy(true)
    try {
      await voidCharge(charge.chargeId, String(new FormData(event.currentTarget).get('reason')).trim())
      setMessage(undefined)
      onClose(true)
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      setMessage(formRefusal(error, { types: { 'charge-not-pending': 'Este cargo ya se pagó o se anuló.' } }).form)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={charge !== null} title="Anular cargo" onDismiss={busy ? undefined : () => onClose(false)}>
      {charge && (
        <form onSubmit={confirm} className="flex flex-col gap-4">
          <p>
            {charge.description} de {charge.clientName ?? 'este cliente'}, <Money amount={charge.amount} currency={charge.currency} />. Deja de estar pendiente y no se
            puede deshacer.
          </p>
          <TextAreaField name="reason" label="Motivo" required maxLength={500} rows={3} />
          <FormMessage message={message} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onClose(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy ? <Loader label="Anulando" tone="button" /> : 'Anular cargo'}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

function columns(onVoid: (row: Row) => void): Column<Row>[] {
  return [
    { header: 'Cliente', cell: (c) => <Link to={`/clientes/${c.clientId}`}>{c.clientName ?? 'Cliente'}</Link> },
    { header: 'Concepto', cell: (c) => c.description },
    {
      header: 'Vence',
      cell: (c) =>
        c.dueAt ? (
          <span className="flex items-center gap-2">
            <DateText value={c.dueAt} />
            {c.overdue && <StatusBadge tone="refusal">Vencido</StatusBadge>}
          </span>
        ) : (
          '—'
        ),
    },
    { header: 'Valor', cell: (c) => <Money amount={c.amount} currency={c.currency} />, figures: true },
    {
      header: 'Acciones',
      action: true,
      cell: (c) => (
        <span className="flex gap-2">
          <Action to={`/clientes/${c.clientId}/cobrar`}>
            Cobrar
          </Action>
          <Action needs={{ all: ['memberships.write'] }} variant="outline" onClick={() => onVoid(c)}>
            Anular
          </Action>
        </span>
      ),
    },
  ]
}

export function Component() {
  const { overdueOnly, page } = useLoaderData<typeof loader>()
  const [params] = useSearchParams()
  const submit = useSubmit()
  const revalidator = useRevalidator()
  const [voiding, setVoiding] = useState<Row | null>(null)
  const { rows, loadMore, loading } = useMorePages(page, (cursor) => charges({ overdueOnly, cursor }).then(withClientNames))

  return (
    <>
      <PageHeader title="Cobros" description="Cargos pendientes de pago, los vencidos primero." />
      <Form className="flex items-center gap-2" onChange={(event) => void submit(event.currentTarget, { replace: true })}>
        <label className="flex min-h-control items-center gap-2">
          <input type="checkbox" name="vencidos" value="si" defaultChecked={params.get('vencidos') === 'si'} />
          Solo vencidos
        </label>
      </Form>
      {rows.length === 0 ? (
        <EmptyState title={overdueOnly ? 'Ningún cargo vencido' : 'Ningún cargo pendiente'} text="Todos están al día." />
      ) : (
        <DataList label="Cargos pendientes" rows={rows} rowKey={(c) => c.chargeId} columns={columns(setVoiding)} onLoadMore={loadMore} loadingMore={loading} />
      )}
      <VoidDialog
        charge={voiding}
        onClose={(voided) => {
          setVoiding(null)
          if (voided) void revalidator.revalidate()
        }}
      />
    </>
  )
}
