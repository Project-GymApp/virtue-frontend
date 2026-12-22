import { useState, type ReactNode } from 'react'
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { text, type Messages, type Outcome } from '@/lib/forms'
import { price } from '@/site/price'
import { authorOf, type Actor } from '../authors'
import { History, type Entry } from '../History'
import { operatorNames } from '../operators/names'
import { refused } from '../refusals'
import { When } from '../values'
import { attachPlan, liftSuspension, movePlan, readGym, restoreSubscription, suspendGym, type Change, type GymDetail, type Period } from './api'
import { LiftDialog, PlanDialog, SuspendDialog } from './dialogs'
import { CAUSE, PERIOD, STATUS } from './words'

// `/gimnasios/:tenantId`: what Virtue needs to know of a gym and what it can do about it. Nothing of its
// clients, staff, sales or payments (015 FR-035).

export async function loader({ params }: LoaderFunctionArgs) {
  const [read, names] = await Promise.all([readGym(params.tenantId ?? ''), operatorNames()])
  return { ...read, names }
}

const AGAIN = 'Ya ves cómo está ahora.'
const MESSAGES: Messages = {
  types: {
    'already-suspended': `Otra persona lo suspendió primero. ${AGAIN}`,
    'not-suspendable': 'Todavía se está preparando; se puede suspender cuando esté listo.',
    'not-suspended': `Virtue ya no lo tiene suspendido. ${AGAIN}`,
    'plan-not-offered': 'Ese plan ya no se ofrece. Elige otro.',
    'no-change': 'Ya tiene ese plan y ese pago.',
    'already-cancelled': `El gimnasio canceló su suscripción. ${AGAIN}`,
    'not-cancelled': `La suscripción ya está activa. ${AGAIN}`,
  },
  fields: { reason: 'Escribe el motivo, entre 3 y 500 letras.' },
}

/** Does it and says what came of it. */
async function perform(id: string, form: FormData): Promise<string> {
  const choice = { planId: text(form, 'planId'), period: text(form, 'period') as Period }
  const version = text(form, 'version')
  switch (form.get('intent')) {
    case 'suspend':
      await suspendGym(id, text(form, 'reason'))
      return 'Gimnasio suspendido. Nadie puede entrar.'
    case 'lift': {
      const { openCauses } = await liftSuspension(id)
      return openCauses.includes('SUBSCRIPTION')
        ? 'Levantaste la suspensión de Virtue. Sigue cerrado porque su suscripción está cancelada.'
        : 'Levantaste la suspensión. El gimnasio está abierto otra vez.'
    }
    case 'attach':
      return (await attachPlan(id, choice)) ? 'El gimnasio ya tiene plan.' : 'El gimnasio ya tenía una suscripción, así que no cambiamos nada. Es la que ves aquí.'
    case 'move':
      await movePlan(id, choice, version)
      return 'Plan cambiado.'
    default:
      await restoreSubscription(id, choice, version)
      return 'Suscripción restaurada.'
  }
}

export async function action({ request, params }: ActionFunctionArgs): Promise<Outcome> {
  try {
    return { ok: true, said: await perform(params.tenantId ?? '', await request.formData()) }
  } catch (error) {
    return refused(error, MESSAGES)
  }
}

const by = (operator: string | null): Actor => (operator ? { type: 'OPERATOR', id: operator } : { type: 'SERVER' })

function changed({ kind, fromPlan, toPlan, fromPeriod, toPeriod }: Change) {
  const from = `${fromPlan?.name ?? ''}, ${fromPeriod ? PERIOD[fromPeriod] : ''}`
  const to = `${toPlan?.name ?? ''}, ${toPeriod ? PERIOD[toPeriod] : ''}`
  return { ACTIVATED: `Empezó con ${to}`, CHANGED: `Cambió de ${from} a ${to}`, CANCELLED: `Se canceló la suscripción (${from})`, RESTORED: `Se restauró la suscripción con ${to}` }[kind]
}

/** Virtue's suspensions and the subscription's changes in one line of time, newest first. */
function historyOf(gym: GymDetail, changes: Change[], names: Record<string, string>): Entry[] {
  const suspensions = gym.suspensions
    .filter((one) => one.cause === 'OPERATOR')
    .flatMap((one): Entry[] => [
      ...(one.closedAt ? [{ key: `fin ${one.closedAt}`, what: 'Virtue levantó la suspensión', who: authorOf(by(one.closedBy), names), when: one.closedAt }] : []),
      { key: `inicio ${one.openedAt}`, what: 'Virtue suspendió el gimnasio', detail: one.reason && `Motivo: ${one.reason}`, who: authorOf(by(one.openedBy), names), when: one.openedAt },
    ])
  const subscription = changes.map((change): Entry => ({
    key: `${change.kind} ${change.occurredAt}`,
    what: changed(change),
    detail: change.price && price(change.price.amount, change.price.currency),
    who: authorOf(change.actor, names),
    when: change.occurredAt,
  }))
  return [...suspensions, ...subscription].sort((a, b) => Date.parse(b.when) - Date.parse(a.when))
}

const card = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5'

function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{children}</dl>
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-ink">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  )
}

type Asking = 'suspend' | 'lift' | 'attach' | 'move' | 'restore'

export function Component() {
  const { gym, subscription, changes, plans, names } = useLoaderData<typeof loader>()
  const [asking, setAsking] = useState<Asking>()
  const [said, setSaid] = useState<string>()
  const ask = (what: Asking) => () => {
    setSaid(undefined)
    setAsking(what)
  }
  const close = (done?: string) => {
    setAsking(undefined)
    setSaid(done)
  }
  const [tone, status] = STATUS[gym.status]
  const planAction: Asking = subscription === null ? 'attach' : subscription?.state === 'CANCELLED' ? 'restore' : 'move'

  return (
    <>
      <PageHeader
        title={gym.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge tone={tone}>{status}</StatusBadge>
            {gym.openCauses.map((cause) => CAUSE[cause]).join('. ')}
          </span>
        }
        actions={
          gym.openCauses.includes('OPERATOR') ? (
            <Button variant="outline" onClick={ask('lift')}>
              Levantar suspensión
            </Button>
          ) : gym.status === 'PROVISIONING' ? undefined : (
            <Button variant="outline" onClick={ask('suspend')}>
              Suspender
            </Button>
          )
        }
      />
      {said && <output className="block rounded-xl bg-tint px-5 py-4 font-medium text-tint-ink">{said}</output>}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="datos-titulo" className={card}>
          <h2 id="datos-titulo" className="text-lg">
            Datos
          </h2>
          <Facts>
            <Fact label="Código corto">{gym.slug}</Fact>
            <Fact label="Se registró">
              <When value={gym.createdAt} />
            </Fact>
            <Fact label="Correo">{gym.email ?? 'No lo ha dado'}</Fact>
            <Fact label="Teléfono">{gym.phone ?? 'No lo ha dado'}</Fact>
            <Fact label="Moneda">{gym.currency ?? 'Sin definir'}</Fact>
            <Fact label="Zona horaria">{gym.timezone ?? 'Sin definir'}</Fact>
          </Facts>
        </section>

        <section aria-labelledby="suscripcion-titulo" className={card}>
          <h2 id="suscripcion-titulo" className="text-lg">
            Suscripción
          </h2>
          {subscription === undefined ? (
            <Unavailable what="Suscripción" detail="Ese servicio no responde ahora, así que tampoco se puede cambiar. Intenta de nuevo en un momento." />
          ) : (
            <>
              {subscription === null ? (
                <p className="text-muted-ink">Este gimnasio no tiene suscripción.</p>
              ) : (
                <Facts>
                  <Fact label="Plan">
                    {subscription.plan.name}, {PERIOD[subscription.period]}
                  </Fact>
                  <Fact label="Precio">{price(subscription.price.amount, subscription.price.currency)}</Fact>
                  <Fact label="Estado">
                    {subscription.state === 'ACTIVE' ? <StatusBadge tone="positive">Activa</StatusBadge> : <StatusBadge tone="warning">Cancelada</StatusBadge>}
                  </Fact>
                  <Fact label="Desde">
                    <When value={subscription.since} />
                  </Fact>
                </Facts>
              )}
              {subscription?.suspension === 'pending' && (
                <p className="text-sm text-warning-ink">{subscription.state === 'CANCELLED' ? 'El gimnasio todavía se está cerrando.' : 'El gimnasio todavía se está abriendo.'} Suele tardar unos segundos.</p>
              )}
              {plans === undefined ? (
                <Unavailable what="Planes" />
              ) : (
                <Button variant="outline" className="self-start" onClick={ask(planAction)}>
                  {{ attach: 'Poner en un plan', move: 'Cambiar de plan', restore: 'Restaurar' }[planAction]}
                </Button>
              )}
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="historia-titulo" className={card}>
        <h2 id="historia-titulo" className="text-lg">
          Historia con Virtue
        </h2>
        {changes === undefined && <Unavailable what="Cambios de la suscripción" detail="Abajo solo están las suspensiones hechas por Virtue." />}
        <History entries={historyOf(gym, changes ?? [], names)} />
      </section>

      {asking === 'suspend' && <SuspendDialog gym={gym} onClose={close} />}
      {asking === 'lift' && <LiftDialog gym={gym} onClose={close} />}
      {(asking === 'attach' || asking === 'move' || asking === 'restore') && plans && (
        <PlanDialog intent={asking} gym={gym} subscription={subscription ?? undefined} plans={plans} onClose={close} />
      )}
    </>
  )
}
