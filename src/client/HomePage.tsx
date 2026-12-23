import { Suspense } from 'react'
import { Await, Link, useLoaderData } from 'react-router'
import { PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { todayIn } from '@/lib/format'
import { readOffer } from '@/lib/gymPage'
import { myCharges, myMembership, myOrder, type Charge, type MyMembership, type Order } from './api'
import { useClientGym } from './gym'
import { Offer } from './Offer'
import { DateText, Money, Part } from './parts'

export function loader() {
  const membership = myMembership()
  const waiting = membership.then(({ active }) => !active).catch(() => false)
  return {
    membership,
    charges: myCharges(),
    order: waiting.then((yes) => (yes ? myOrder() : null)).catch(() => null),
    offer: waiting.then((yes) => (yes ? readOffer() : null)),
  }
}

function Membership({ data }: { data: MyMembership }) {
  const { timezone } = useClientGym()
  const current = data.active
  if (!current) {
    return (
      <p className="text-muted-ink">
        No tienes una membresía vigente.
        {data.lastEnded && (
          <>
            {' '}
            La última, {data.lastEnded.planName}, terminó el <DateText value={data.lastEnded.endedAt} />.
          </>
        )}{' '}
        Elige un plan para entrenar y reservar clases.
      </p>
    )
  }
  const left = Math.round((Date.parse(current.endsAt.slice(0, 10)) - Date.parse(todayIn(timezone))) / 86_400_000)
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <div>
        <dt className="text-sm text-muted-ink">Plan</dt>
        <dd className="font-semibold">{current.plan.name}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted-ink">Vence</dt>
        <dd>
          <DateText value={current.endsAt} />{' '}
          <StatusBadge tone={left <= 7 ? 'warning' : 'positive'}>{left <= 0 ? 'Vence hoy' : `En ${left} días`}</StatusBadge>
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-ink">Desde</dt>
        <dd>
          <DateText value={current.startsAt} />
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-ink">Valor pagado</dt>
        <dd>
          <Money amount={current.finalPrice} currency={current.currency} />
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-sm text-muted-ink">Sedes donde puedes entrenar</dt>
        <dd>{current.branches.map((b) => b.name ?? 'Sede').join(', ')}</dd>
      </div>
    </dl>
  )
}

function Owed({ charges }: { charges: Charge[] }) {
  if (charges.length === 0) return <p className="text-muted-ink">Estás al día.</p>
  return (
    <>
      <ul className="flex flex-col divide-y divide-line">
        {charges.map((charge) => (
          <li key={charge.chargeId} className="flex items-center justify-between gap-3 py-2">
            <span className="flex flex-col">
              <span>{charge.description}</span>
              {charge.dueAt && (
                <span className="text-sm text-muted-ink">
                  Vence <DateText value={charge.dueAt} />
                </span>
              )}
            </span>
            <span className="flex items-center gap-2">
              {charge.overdue && <StatusBadge tone="refusal">Vencido</StatusBadge>}
              <Money amount={charge.amount} currency={charge.currency} />
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-ink">Se pagan en el gimnasio.</p>
    </>
  )
}

const ORDER: Partial<Record<Order['status'], string>> = {
  OPEN: 'Tienes un pedido por pagar',
  PAYING: 'Estamos confirmando tu pago',
  COMPLETING: 'Estamos terminando tu inscripción',
  NOT_SOLD: 'Recibimos un pago que el gimnasio debe revisar',
}

function OrderNotice({ order }: { order: Order | null }) {
  const title = order && ORDER[order.status]
  if (!title) return null
  return (
    <section aria-labelledby="pedido" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tint p-5 text-tint-ink">
      <div className="flex min-w-0 flex-col">
        <h2 id="pedido" className="text-lg">
          {title}
        </h2>
        <p className="wrap-anywhere">
          {order.planName}, <Money amount={order.total} currency={order.currency} />
        </p>
      </div>
      <Button asChild>
        <Link to="/mi/inscribirme" className="text-white no-underline hover:text-white">
          Ver el pedido
        </Link>
      </Button>
    </section>
  )
}

export function Component() {
  const { membership, charges, order, offer } = useLoaderData<typeof loader>()
  return (
    <>
      <PageHeader title="Tu cuenta" />
      <Suspense fallback={null}>
        <Await resolve={order}>{(data) => <OrderNotice order={data} />}</Await>
      </Suspense>
      <Part title="Tu membresía" what="Tu membresía" data={membership}>
        {(data) => <Membership data={data} />}
      </Part>
      <Part title="Cobros pendientes" what="Tus cobros" data={charges}>
        {(data) => <Owed charges={data} />}
      </Part>
      <Offer data={offer} />
    </>
  )
}
