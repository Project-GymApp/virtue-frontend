import { useLoaderData } from 'react-router'
import { PageHeader, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { useMorePages, type Page } from '@/lib/useMorePages'
import { myMemberships, myPayments, type Payment } from './api'
import { DateText, Money, Part } from './parts'

// `/mi/historial`: memberships and payments, newest first, with the figures recorded at sale (013 FR-022).

export async function loader() {
  // Payments are awaited to page them; a failure shows that part unavailable, never empty.
  const payments = await myPayments().catch(() => null)
  return { memberships: myMemberships(), payments }
}

function Payments({ first }: { first: Page<Payment> }) {
  const { rows, loadMore, loading } = useMorePages(first, myPayments)
  if (rows.length === 0) return <p className="text-muted-ink">Todavía no tienes pagos.</p>
  return (
    <>
      <ul aria-label="Pagos" className="flex flex-col divide-y divide-line">
        {rows.map((p) => (
          <li key={p.paymentId} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex flex-col">
              <DateText value={p.paidAt} />
              <span className="text-sm text-muted-ink">
                {p.paymentMethodName} · Recibo <span className="figures">{p.receiptNumber}</span>
              </span>
            </span>
            <Money amount={p.amount} currency={p.currency} />
          </li>
        ))}
      </ul>
      {loadMore && (
        <Button variant="outline" disabled={loading} onClick={() => void loadMore()}>
          Ver más
        </Button>
      )}
    </>
  )
}

export function Component() {
  const { memberships, payments } = useLoaderData<typeof loader>()
  return (
    <>
      <PageHeader title="Historial" />
      <Part title="Membresías" what="Tus membresías" data={memberships}>
        {(items) =>
          items.length === 0 ? (
            <p className="text-muted-ink">Todavía no tienes membresías.</p>
          ) : (
            <ul aria-label="Membresías" className="flex flex-col divide-y divide-line">
              {items.map((m) => (
                <li key={m.membershipId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex flex-col">
                    <span>
                      {m.origin === 'RENEWAL' ? 'Renovación' : 'Inscripción'} · {m.plan.name}
                    </span>
                    <span className="text-sm text-muted-ink">
                      <DateText value={m.startsAt} /> – <DateText value={m.endsAt} />
                    </span>
                  </span>
                  <Money amount={m.finalPrice} currency={m.currency} />
                </li>
              ))}
            </ul>
          )
        }
      </Part>
      <section aria-label="Pagos" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 className="text-lg">Pagos</h2>
        {payments ? <Payments first={payments} /> : <Unavailable what="Tus pagos" />}
      </section>
    </>
  )
}
