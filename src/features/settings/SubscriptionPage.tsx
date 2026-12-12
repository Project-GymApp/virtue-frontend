import { useState } from 'react'
import { Form, useActionData, useLoaderData, useNavigation } from 'react-router'
import { Action } from '@/components/Action'
import { Dialog } from '@/components/Dialog'
import { CheckboxField, FormMessage } from '@/components/fields'
import { EmptyState, Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { api } from '@/lib/api'
import { outcome, text, type Outcome } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useCan } from '@/session/can'
import { useGym } from '@/shell/gymContext'

// `/ajustes/suscripcion` (US8, FR-070): the gym's plan with Virtue (010) as the service reports it,
// changing plan or period (at once), and cancelling with a second confirmation. No renewal date while
// Virtue does not bill gyms (Clarification Q6). Cancelling suspends the gym; only Virtue restores it.

type Period = 'MONTHLY' | 'YEARLY'

interface OfferedPlan {
  id: string
  name: string
  description: string
  monthlyPrice: string
  yearlyPrice: string
  currency: string
  withdrawn?: true
}

interface Subscription {
  state: 'ACTIVE' | 'CANCELLED'
  plan: { id: string; name: string; description: string }
  period: Period
  price: { amount: string; currency: string }
  since: string
  suspension: 'none' | 'pending' | 'applied'
  offeredPlans: OfferedPlan[]
}

/** `null`: the gym has no subscription yet (a gym set up by hand, waiting for Virtue). */
export async function loader() {
  try {
    return (await api<Subscription>('subscription', '/subscription')).data
  } catch (error) {
    if (error instanceof Refusal && error.status === 404) return null
    throw error
  }
}

const MESSAGES = {
  types: {
    'no-change': 'Ya tienes ese plan con ese pago.',
    'plan-not-offered': 'Ese plan ya no se ofrece. Recarga la página para ver los que hay.',
    'already-cancelled': 'La suscripción ya estaba cancelada.',
    'confirmation-required': 'Marca que entiendes lo que pasa al cancelar.',
  },
} as const

type Result = Outcome & { intent?: string; at?: string }

export async function action({ request }: { request: Request }): Promise<Result> {
  const form = await request.formData()
  const intent = String(form.get('intent'))
  const result = await outcome(
    () =>
      intent === 'cancel'
        ? api('subscription', '/subscription/cancel', { body: { confirm: form.get('understood') === 'si' } })
        : api('subscription', '/subscription/plan', { method: 'PUT', body: { planId: text(form, 'planId'), period: text(form, 'period') } }),
    MESSAGES,
  )
  return { ...result, intent, at: new Date().toISOString() }
}

const PER = { MONTHLY: 'al mes', YEARLY: 'al año' } as const
const PERIOD = { MONTHLY: 'Mensual', YEARLY: 'Anual' } as const

function changeLabel(plan: OfferedPlan, period: Period, held: Subscription) {
  if (plan.id === held.plan.id) return period === 'YEARLY' ? 'Cambiar a pago anual' : 'Cambiar a pago mensual'
  return `Pasar a ${plan.name} ${PERIOD[period].toLowerCase()}`
}

function Plans({ subscription, busy, refusal }: { subscription: Subscription; busy: boolean; refusal?: string }) {
  const [period, setPeriod] = useState<Period>(subscription.period)
  const manage = useCan()({ all: ['subscription.manage'] })
  const shown = subscription.offeredPlans.filter((p) => !p.withdrawn || p.id === subscription.plan.id)
  return (
    <section aria-labelledby="cambiar" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="cambiar" className="text-lg">
            Cambiar de plan
          </h2>
          <p className="text-sm text-muted-ink">El cambio aplica de inmediato.</p>
        </div>
        <fieldset className="flex rounded-md border border-line-strong p-0.5">
          <legend className="sr-only">Pago</legend>
          {(['MONTHLY', 'YEARLY'] as const).map((p) => (
            <label key={p} className="cursor-pointer rounded px-3 py-1.5 text-sm font-medium has-checked:bg-pine has-checked:text-white">
              <input type="radio" name="periodo" value={p} checked={period === p} onChange={() => setPeriod(p)} className="sr-only" />
              {PERIOD[p]}
            </label>
          ))}
        </fieldset>
      </div>
      <FormMessage message={refusal} />
      <ul className="grid gap-3 md:grid-cols-2">
        {shown.map((plan) => {
          const held = plan.id === subscription.plan.id
          const current = held && period === subscription.period
          return (
            <li key={plan.id} className="flex flex-col gap-2 rounded-lg border border-line p-4 aria-[current=true]:border-pine" aria-current={current || undefined}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{plan.name}</h3>
                {held && <StatusBadge tone="positive">Tu plan</StatusBadge>}
                {plan.withdrawn && <StatusBadge tone="neutral">Ya no se ofrece</StatusBadge>}
              </div>
              {plan.description && <p className="text-sm text-muted-ink">{plan.description}</p>}
              <p>
                <span className="text-xl font-semibold">
                  <Money amount={period === 'MONTHLY' ? plan.monthlyPrice : plan.yearlyPrice} currency={plan.currency} />
                </span>{' '}
                {PER[period]}
              </p>
              <p className="text-sm text-muted-ink">
                o <Money amount={period === 'MONTHLY' ? plan.yearlyPrice : plan.monthlyPrice} currency={plan.currency} /> {PER[period === 'MONTHLY' ? 'YEARLY' : 'MONTHLY']}
              </p>
              {manage && !current && !plan.withdrawn && (
                <Form method="post" className="mt-auto">
                  <input type="hidden" name="intent" value="change" />
                  <input type="hidden" name="planId" value={plan.id} />
                  <input type="hidden" name="period" value={period} />
                  <Button type="submit" variant={held ? 'outline' : 'default'} disabled={busy}>
                    {changeLabel(plan, period, subscription)}
                  </Button>
                </Form>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function CancelDialog({ open, gymName, busy, refusal, onClose }: { open: boolean; gymName: string; busy: boolean; refusal?: string; onClose: () => void }) {
  const [understood, setUnderstood] = useState(false)
  return (
    <Dialog open={open} title={`¿Cancelar la suscripción de ${gymName}?`} onDismiss={busy ? undefined : onClose}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intent" value="cancel" />
        <p className="text-muted-ink">
          Al confirmar se cancela <strong className="font-semibold text-ink">hoy</strong>. En máximo 10 minutos nadie del gimnasio, ni tú, podrá entrar a Virtue. Los clientes,
          membresías y pagos se conservan.
        </p>
        <p className="text-muted-ink">Para volver, hay que pedírselo a Virtue: desde aquí no se puede reactivar.</p>
        <CheckboxField
          name="understood"
          label="Entiendo que el gimnasio pierde el acceso a Virtue."
          checked={understood}
          onChange={(event) => setUnderstood(event.currentTarget.checked)}
        />
        <FormMessage message={refusal} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            No cancelar
          </Button>
          <Button type="submit" variant="destructive" disabled={busy || !understood}>
            {busy ? <Loader label="Cancelando" tone="button" /> : 'Cancelar suscripción'}
          </Button>
        </div>
      </Form>
    </Dialog>
  )
}

export function Component() {
  const subscription = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state !== 'idle'
  const gym = useGym()
  const [cancelling, setCancelling] = useState(false)
  const refusalOf = (intent: string) => (result && 'fields' in result && result.intent === intent ? result.form : undefined)
  const justCancelled = result?.intent === 'cancel' && 'ok' in result
  if (justCancelled && cancelling) setCancelling(false)

  if (!subscription) {
    return (
      <>
        <PageHeader title="Suscripción" />
        <EmptyState title="Tu gimnasio aún no tiene suscripción" text="Virtue la registra cuando termina de preparar el gimnasio. Si ya pasó un día, escríbele a Virtue." />
      </>
    )
  }

  const active = subscription.state === 'ACTIVE'

  return (
    <>
      <PageHeader title="Suscripción" description="Tu plan con Virtue, para el gimnasio completo." />

      {!active && (
        <output className="block rounded-md bg-warning px-4 py-3 text-sm text-warning-ink">
          <span className="block font-semibold">
            {justCancelled && result.at ? (
              <>
                Cancelada hoy, <DateText value={result.at} />.
              </>
            ) : (
              'La suscripción está cancelada.'
            )}
          </span>
          <span className="block">
            {subscription.suspension === 'applied'
              ? 'En unos minutos se cierran todas las sesiones del gimnasio. Tus datos quedan guardados; para volver, escribe a Virtue.'
              : 'Virtue está cerrando el acceso del gimnasio; en unos minutos se cierran todas las sesiones. Tus datos quedan guardados; para volver, escribe a Virtue.'}
          </span>
        </output>
      )}

      <section aria-labelledby="tu-plan" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 id="tu-plan" className="text-sm font-medium text-muted-ink">
          Tu plan con Virtue
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-2xl font-semibold">{subscription.plan.name}</p>
          {active ? <StatusBadge tone="positive">Activa</StatusBadge> : <StatusBadge tone="neutral">Cancelada</StatusBadge>}
        </div>
        {subscription.plan.description && <p className="text-muted-ink">{subscription.plan.description}</p>}
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted-ink">Pago</dt>
            <dd>{PERIOD[subscription.period]}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-ink">Precio</dt>
            <dd>
              <Money amount={subscription.price.amount} currency={subscription.price.currency} /> {PER[subscription.period]}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-ink">Activa desde</dt>
            <dd>
              <DateText value={subscription.since} />
            </dd>
          </div>
        </dl>
        {result?.intent === 'change' && 'ok' in result && (
          <output className="text-sm text-tint-ink">
            Listo: tu plan ya es {subscription.plan.name}, con pago {PERIOD[subscription.period].toLowerCase()}.
          </output>
        )}
      </section>

      {active && (
        <>
          <Plans key={`${subscription.plan.id}:${subscription.period}`} subscription={subscription} busy={busy} refusal={refusalOf('change')} />

          <section aria-labelledby="cancelar" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
            <h2 id="cancelar" className="text-lg">
              Cancelar la suscripción
            </h2>
            <p className="text-sm text-muted-ink">El gimnasio deja de poder usar Virtue. Los datos se conservan, pero solo Virtue puede reactivarlo.</p>
            <Action type="button" variant="destructive" needs={{ all: ['subscription.manage'] }} onClick={() => setCancelling(true)}>
              Cancelar suscripción
            </Action>
          </section>
          <CancelDialog key={String(cancelling)} open={cancelling} gymName={gym.name} busy={busy} refusal={refusalOf('cancel')} onClose={() => setCancelling(false)} />
        </>
      )}
    </>
  )
}
