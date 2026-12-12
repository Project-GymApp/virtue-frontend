import type { ReactNode } from 'react'
import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { receipt } from '@/features/sales/api'

// `/pagos/:paymentId/recibo` (US3-2, FR-033): the receipt as Billing keeps it - the same figures every
// time it is opened or reprinted. On paper only the ticket prints, as an 80 mm column (Clarification Q5).

export async function loader({ params }: LoaderFunctionArgs) {
  return { receipt: await receipt(params.paymentId ?? '') }
}

const number = (n: number) => `R-${String(n).padStart(6, '0')}`

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-ink print:text-black">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

export function Component() {
  const { receipt: r } = useLoaderData<typeof loader>()
  return (
    <div className="flex flex-col items-start gap-5">
      <article
        aria-labelledby="recibo"
        className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-line bg-surface p-6 text-sm print:w-[72mm] print:max-w-none print:gap-2 print:rounded-none print:border-0 print:p-0 print:text-[11px] print:text-black"
      >
        <header className="flex flex-col gap-1 text-center">
          <p className="font-semibold">{r.gymName}</p>
          <h1 id="recibo" className="text-2xl print:text-base">
            Recibo <span className="figures">{number(r.receiptNumber)}</span>
          </h1>
          <p className="text-muted-ink print:text-black">
            <DateText value={r.paidAt} withTime />
          </p>
        </header>
        <dl className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
          <Row label="Cliente">{r.clientName}</Row>
          <Row label="Atendió">{r.staffName}</Row>
        </dl>
        <dl className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
          {r.lines.map((line, index) => (
            // Lines have no id of their own; their order is the receipt's.
            // eslint-disable-next-line react/no-array-index-key
            <Row key={index} label={line.description}>
              <Money amount={line.amount} currency={r.currency} />
            </Row>
          ))}
        </dl>
        <dl className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
          <div className="flex justify-between gap-3 text-lg font-semibold print:text-sm">
            <dt>Total pagado</dt>
            <dd>
              <Money amount={r.total} currency={r.currency} />
            </dd>
          </div>
          <Row label="Forma de pago">{r.method}</Row>
          {r.reference && <Row label="Referencia">{r.reference}</Row>}
        </dl>
        <p className="text-center text-xs text-muted-ink print:text-black">Reimpresiones muestran los mismos valores.</p>
      </article>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => window.print()}>Imprimir recibo</Button>
        <Button asChild variant="outline">
          <Link to={`/clientes/${r.clientId}`}>Volver a la ficha</Link>
        </Button>
      </div>
    </div>
  )
}
