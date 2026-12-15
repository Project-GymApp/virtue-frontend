import { useLoaderData } from 'react-router'
import { PageHeader, StatusBadge } from '@/components/page'
import { todayIn } from '@/lib/format'
import { myCharges, myMembership, type Charge, type MyMembership } from './api'
import { useClientGym } from './gym'
import { DateText, Money, Part } from './parts'

// `/mi`: the active membership and what is owed (013 US2). Each part loads and fails on its own.

export function loader() {
  return { membership: myMembership(), charges: myCharges() }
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
        Renuévala en la recepción del gimnasio.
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

export function Component() {
  const { membership, charges } = useLoaderData<typeof loader>()
  return (
    <>
      <PageHeader title="Tu cuenta" />
      <Part title="Tu membresía" what="Tu membresía" data={membership}>
        {(data) => <Membership data={data} />}
      </Part>
      <Part title="Cobros pendientes" what="Tus cobros" data={charges}>
        {(data) => <Owed charges={data} />}
      </Part>
    </>
  )
}
