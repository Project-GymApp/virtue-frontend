import { useState, type FormEvent } from 'react'
import { Link, useLoaderData, useNavigate, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { FormMessage } from '@/components/fields'
import { EmptyState, Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { getClient } from '@/features/clients/api'
import { money } from '@/lib/format'
import { formRefusal } from '@/lib/forms'
import { useGym } from '@/shell/gymContext'
import { pendingCharges } from '@/features/clients/billing'
import { pay, paymentFrom, paymentMethods, type Paid } from './api'
import { PaymentFields } from './PaymentFields'
import { LeaveUnsure, SaleProgress } from './SaleNotice'
import type { Outcome } from './saleAttempt'
import { useSaleAttempt } from './useSaleAttempt'

// `/clientes/:clientId/cobrar` (US3-6): the client's pending charges, the ones chosen paid at once, for
// exactly their sum.

export async function loader({ params }: LoaderFunctionArgs) {
  const clientId = params.clientId ?? ''
  const [{ data: client }, charges, methods] = await Promise.all([getClient(clientId), pendingCharges(clientId), paymentMethods()])
  return { client, charges, methods }
}

const REFUSED: Record<string, string> = {
  'charge-not-pending': 'Uno de los cargos ya se pagó o se anuló. Revisa la lista y vuelve a cobrar.',
  'amount-mismatch': 'El valor no coincide con los cargos elegidos. Revisa la lista y vuelve a cobrar.',
  'payment-method-not-active': 'Esa forma de pago ya no está activa; elige otra.',
}

type Body = Parameters<typeof pay>[0]

export function Component() {
  const { client, charges, methods } = useLoaderData<typeof loader>()
  const { currency } = useGym()
  const navigate = useNavigate()
  const revalidator = useRevalidator()
  const [chosen, setChosen] = useState<string[]>(() => charges.map((charge) => charge.chargeId))
  const [message, setMessage] = useState<string>()
  const [activeUntil, setActiveUntil] = useState<string>()
  const attempt = useSaleAttempt<Body, Paid>(`cobrar:${client.clientId}`, pay)
  const sending = attempt.state.name === 'sending'
  const name = `${client.firstName} ${client.lastName}`
  const selected = charges.filter((charge) => chosen.includes(charge.chargeId))
  // The sum of Billing's own amounts, in cents so no float drifts.
  const total = selected.reduce((sum, charge) => sum + Math.round(Number(charge.amount) * 100), 0) / 100

  async function finish(outcome: Outcome<Paid> | undefined) {
    if (!outcome) return
    if (outcome.name === 'done') return navigate(`/pagos/${outcome.result.paymentId}/recibo`)
    if (outcome.name !== 'refused') return
    const { refusal } = outcome
    if (refusal.type === 'membership-still-active') {
      setActiveUntil(String(refusal.extensions.endsAt ?? ''))
    } else {
      setMessage(formRefusal(refusal, { types: REFUSED }).form)
      if (refusal.type === 'charge-not-pending') await revalidator.revalidate()
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage(undefined)
    setActiveUntil(undefined)
    const body = { clientId: client.clientId, chargeIds: selected.map((charge) => charge.chargeId), ...paymentFrom(new FormData(event.currentTarget)), amount: total }
    void attempt.confirm(body).then(finish)
  }

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to={`/clientes/${client.clientId}`}>{name}</Link> / Cobrar pendientes
      </nav>
      <PageHeader title="Cobrar pendientes" />
      {charges.length === 0 && attempt.state.name !== 'unknown' ? (
        <EmptyState title="No tiene cobros pendientes" text="Está al día." action={<Link to={`/clientes/${client.clientId}`}>Volver a la ficha</Link>} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
          <form id="cobro" onSubmit={confirm} className="flex flex-col gap-5">
            <fieldset disabled={sending} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
              <legend className="sr-only">Cargos a pagar</legend>
              <h2 aria-hidden="true" className="text-lg">
                Cargos a pagar
              </h2>
              {charges.map((charge) => (
                <label key={charge.chargeId} className="flex min-h-control cursor-pointer items-center gap-3 rounded-md border border-line-strong px-3 py-2 has-checked:border-pine has-checked:bg-tint">
                  <input
                    type="checkbox"
                    name="chargeId"
                    value={charge.chargeId}
                    checked={chosen.includes(charge.chargeId)}
                    onChange={(event) =>
                      setChosen((current) => (event.target.checked ? [...current, charge.chargeId] : current.filter((id) => id !== charge.chargeId)))
                    }
                  />
                  <span className="flex flex-1 flex-col">
                    <span>{charge.description}</span>
                    {charge.dueAt && (
                      <span className="text-sm text-muted-ink">
                        {charge.overdue ? 'Venció el' : 'Vence el'} <DateText value={charge.dueAt} />
                      </span>
                    )}
                  </span>
                  {charge.overdue && <StatusBadge tone="refusal">Vencido</StatusBadge>}
                  <Money amount={charge.amount} currency={charge.currency} />
                </label>
              ))}
            </fieldset>
            <fieldset disabled={sending} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
              <legend className="sr-only">Pago</legend>
              <h2 aria-hidden="true" className="text-lg">
                Pago
              </h2>
              <PaymentFields methods={methods} />
              <p className="text-sm text-muted-ink">El valor es la suma de los cargos elegidos; no se puede cambiar. Al pagar la renovación empieza la nueva membresía.</p>
            </fieldset>
          </form>

          <section aria-labelledby="resumen" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-6">
            <h2 id="resumen" className="text-lg">
              Resumen
            </h2>
            <p className="flex flex-col">
              <span className="font-semibold">{name}</span>
              <span className="figures text-sm text-muted-ink">
                {client.documentType} {client.documentNumber}
              </span>
            </p>
            <dl className="flex flex-col gap-2">
              {selected.map((charge) => (
                <div key={charge.chargeId} className="flex justify-between gap-3">
                  <dt className="text-muted-ink">{charge.description}</dt>
                  <dd>
                    <Money amount={charge.amount} currency={charge.currency} />
                  </dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-line pt-3 text-lg font-semibold">
                <dt>Total</dt>
                <dd>
                  <Money amount={total} />
                </dd>
              </div>
            </dl>
            <FormMessage message={message} />
            {activeUntil && (
              <p role="alert" className="rounded-lg bg-warning px-4 py-3 text-sm text-warning-ink">
                Su membresía actual vence el <DateText value={activeUntil} />. La renovación se cobra cuando termine, para que la nueva empiece ese día.
              </p>
            )}
            <SaleProgress state={attempt.state} onRetry={() => void attempt.retry().then(finish)} />
            {attempt.state.name !== 'unknown' && (
              <Button type="submit" form="cobro" disabled={sending || selected.length === 0}>
                {sending ? <Loader label="Confirmando" tone="button" /> : `Registrar pago ${money(total, currency)}`}
              </Button>
            )}
          </section>
        </div>
      )}
      <LeaveUnsure blocker={attempt.blocker} />
    </>
  )
}
