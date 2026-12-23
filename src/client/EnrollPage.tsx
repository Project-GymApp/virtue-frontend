import { useEffect, useState, type ReactNode } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useRevalidator, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { FormMessage, SelectField } from '@/components/fields'
import { EmptyState, Loader, PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { GymOnPage, PagePlan } from '@/gym/api'
import { Contact } from '@/gym/parts/Contact'
import { Plans } from '@/gym/parts/Plans'
import type { Read } from '@/gym/useRead'
import { duration } from '@/lib/duration'
import { date, dateTime, money } from '@/lib/format'
import { pageGym, pagePlans, readOf } from '@/lib/gymPage'
import { refusedOr, text, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { dropOrder, myOrder, orderFigures, placeOrder, type Figures, type Order } from './api'
import { useClientGym } from './gym'
import { EnrollLink } from './Offer'
import { DateText, Money } from './parts'

const EVERY_MS = 3000

interface Choice {
  plan?: PagePlan
  branchId?: string
  figures?: Read<Figures>
  gone: boolean
}

type Data = { order: Order; branchName?: string } | { gym: Read<GymOnPage>; plans: Read<PagePlan[]>; choice: Choice; replaces: Order | null }

async function choiceOf(query: URLSearchParams, gym: Read<GymOnPage>, plans: Read<PagePlan[]>): Promise<Choice> {
  const planId = query.get('plan')
  if (!planId || plans.status !== 'ready') return { gone: false }
  const plan = plans.data.find((one) => one.planId === planId)
  if (!plan || plan.branchIds.length === 0) return { gone: true }
  const open = gym.status === 'ready' ? gym.data.branches.filter((branch) => plan.branchIds.includes(branch.branchId)).map((branch) => branch.branchId) : plan.branchIds
  const asked = query.get('sede')
  const branchId = asked && open.includes(asked) ? asked : open.length === 1 ? open[0] : undefined
  return { plan, branchId, gone: false, figures: branchId ? await readOf(() => orderFigures(planId, branchId)) : undefined }
}

export async function loader({ request }: LoaderFunctionArgs): Promise<Data> {
  const query = new URL(request.url).searchParams
  const order = await myOrder()
  const choosing = query.has('plan') || query.has('elegir')
  if (order && (!choosing || order.status === 'PAYING' || order.status === 'COMPLETING')) {
    const gym = await readOf(pageGym)
    return { order, branchName: gym.status === 'ready' ? gym.data.branches.find((branch) => branch.branchId === order.branchId)?.name : undefined }
  }
  const [gym, plans] = await Promise.all([readOf(pageGym), readOf(pagePlans)])
  return { gym, plans, choice: await choiceOf(query, gym, plans), replaces: order?.status === 'OPEN' ? order : null }
}

const REFUSALS = {
  types: {
    'order-being-paid': 'Hay un pago en curso de tu pedido. Espera a que termine para cambiarlo.',
    'amount-mismatch': 'El valor cambió mientras lo mirabas. Revisa el total de ahora y vuelve a pedirlo.',
  },
}

export async function action({ request }: ActionFunctionArgs): Promise<FormRefusal | Response> {
  const form = await request.formData()
  try {
    if (form.get('intent') === 'drop') await dropOrder()
    else await placeOrder({ planId: text(form, 'planId'), branchId: text(form, 'branchId'), total: Number(text(form, 'total')) })
  } catch (error) {
    return refusedOr(error, REFUSALS)
  }
  return redirect(form.get('intent') === 'drop' ? '/mi/inscribirme?elegir=1' : '/mi/inscribirme')
}

function Total({ figures, children }: { figures: Omit<Figures, 'startsAt' | 'endsAt'>; children?: ReactNode }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2">
      {children}
      <dt>
        {figures.planName}, {duration(figures.durationValue, figures.durationUnit)}
      </dt>
      <dd>
        <Money amount={figures.basePrice} currency={figures.currency} />
      </dd>
      {figures.enrollmentFee > 0 && (
        <>
          <dt>Cuota de inscripción, solo la primera vez</dt>
          <dd>
            <Money amount={figures.enrollmentFee} currency={figures.currency} />
          </dd>
        </>
      )}
      <dt className="border-t border-line pt-2 text-lg font-semibold">Total</dt>
      <dd className="border-t border-line pt-2 text-right text-lg font-semibold">
        <Money amount={figures.total} currency={figures.currency} />
      </dd>
    </dl>
  )
}

const card = 'flex flex-col items-start gap-4 rounded-xl border border-line bg-surface p-5 [&>dl]:w-full'

const toChoose = '/mi/inscribirme?elegir=1'

function LinkButton({ to, children, outline }: { to: string; children: string; outline?: boolean }) {
  return (
    <Button asChild variant={outline ? 'outline' : 'default'}>
      <Link to={to} className={outline ? 'text-ink no-underline' : 'text-white no-underline hover:text-white'}>
        {children}
      </Link>
    </Button>
  )
}

function useLiveOrder(first: Order) {
  const [latest, setLatest] = useState(first)
  const order = latest.orderId === first.orderId ? latest : first
  const waiting = order.status === 'PAYING' || order.status === 'COMPLETING'
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void myOrder().then(
        (now) => now && setLatest(now),
        () => undefined,
      )
    }, EVERY_MS)
    return () => clearInterval(timer)
  }, [waiting])
  return order
}

function PlacedOrder({ first, branchName, refusal, busy }: { first: Order; branchName?: string; refusal?: FormRefusal; busy: boolean }) {
  const gym = useClientGym()
  const order = useLiveOrder(first)
  const submit = useSubmit()
  const named = (
    <p>
      <strong className="font-semibold wrap-anywhere">{order.planName}</strong>
      {branchName && ` en ${branchName}`}, <Money amount={order.total} currency={order.currency} />
    </p>
  )
  switch (order.status) {
    case 'PAYING':
    case 'COMPLETING':
      return (
        <section aria-live="polite" className={card}>
          <h2 className="text-lg">{order.status === 'PAYING' ? 'Estamos confirmando tu pago' : 'Recibimos tu pago y estamos terminando'}</h2>
          {named}
          <Loader label={order.status === 'PAYING' ? 'Esperando la confirmación del pago' : 'Activando tu membresía'} />
          <p className="text-muted-ink">
            {order.status === 'PAYING'
              ? 'Puede tardar unos minutos según el medio de pago. Puedes cerrar esta página: tu membresía se activa sola cuando se confirme.'
              : 'Está tardando más de lo normal, pero no tienes que hacer nada ni pagar otra vez.'}
          </p>
        </section>
      )
    case 'SOLD':
      return (
        <section aria-live="polite" className={card}>
          <h2 className="text-lg">Listo, tu membresía está activa</h2>
          {named}
          <p className="text-muted-ink">El recibo está en tu historial.</p>
          <div className="flex flex-wrap gap-2">
            <LinkButton to="/mi/horario">Reservar una clase</LinkButton>
            <LinkButton to="/mi" outline>
              Ver mi membresía
            </LinkButton>
          </div>
        </section>
      )
    case 'NOT_SOLD':
      return (
        <section aria-live="polite" className={card}>
          <h2 className="text-lg">Recibimos tu pago, pero no pudimos activar el plan</h2>
          {named}
          <p className="text-muted-ink">El gimnasio ya lo ve y debe resolverlo contigo: activar el plan o devolverte el dinero. No pagues otra vez.</p>
          <Contact gym={gym} />
        </section>
      )
    case 'CLOSED':
      return (
        <section className={card}>
          <h2 className="text-lg">{order.closeReason === 'SOLD_AT_DESK' ? 'Tu inscripción se hizo en el gimnasio' : 'Este plan ya no se vende'}</h2>
          {named}
          {order.closeReason === 'SOLD_AT_DESK' ? (
            <LinkButton to="/mi">Ver mi membresía</LinkButton>
          ) : (
            <>
              <p className="text-muted-ink">Cerramos tu pedido y no se cobró nada. Elige otro plan.</p>
              <LinkButton to={toChoose}>Elegir otro plan</LinkButton>
            </>
          )}
        </section>
      )
    default:
      return (
        <section aria-labelledby="pedido" className={card}>
          <h2 id="pedido" className="text-lg">
            Tu pedido
          </h2>
          {order.lastAttemptEnded && (
            <p role="alert" className="rounded-md bg-warning px-4 py-3 text-warning-ink">
              El último pago no se aprobó y no te inscribimos. Puedes intentarlo otra vez.
            </p>
          )}
          <Total figures={order}>
            {branchName && (
              <>
                <dt>Sede</dt>
                <dd className="text-right">{branchName}</dd>
              </>
            )}
          </Total>
          <p className="text-muted-ink">Guardamos este valor hasta el {dateTime(order.holdsUntil, gym.timezone)}. Tu membresía empieza cuando se registre el pago.</p>
          {!order.payUrl && (
            <div className="flex flex-col gap-1">
              <h3 className="text-base">Cómo pagar</h3>
              <p>Paga en la recepción del gimnasio con tu documento: allí ya ven tu pedido.{gym.whatsapp ? ' También puedes escribir por WhatsApp.' : ''}</p>
            </div>
          )}
          <FormMessage message={refusal?.form} />
          <div className="flex flex-wrap gap-2">
            {order.payUrl && (
              <Button asChild>
                <a href={order.payUrl} className="text-white no-underline hover:text-white">
                  Pagar {money(order.total, order.currency)}
                </a>
              </Button>
            )}
            <Contact gym={gym} plan={order.planName} />
            <LinkButton to={toChoose} outline>
              Cambiar de plan
            </LinkButton>
            <Button variant="ghost" disabled={busy} onClick={() => void submit({ intent: 'drop' }, { method: 'post' })}>
              Quitar el pedido
            </Button>
          </div>
        </section>
      )
  }
}

function NoFigures({ refusal }: { refusal?: Refusal }) {
  const { timezone, ...gym } = useClientGym()
  const { endsAt, amount, currency, dueAt } = (refusal?.extensions ?? {}) as Record<string, string | undefined>
  if (refusal?.type === 'membership-still-active') {
    return <EmptyState title="Tu membresía sigue vigente" text={endsAt ? `Vence el ${date(endsAt, timezone)}. Cuando termine podrás elegir el siguiente plan aquí.` : 'Cuando termine podrás elegir el siguiente plan aquí.'} />
  }
  if (refusal?.type === 'renewal-pending') {
    return (
      <div className="flex flex-col items-start gap-3">
        <EmptyState
          title="Tienes una renovación sin pagar"
          text={`${amount && currency ? `Son ${money(amount, currency)}` : 'Está pendiente'}${dueAt ? `, con plazo hasta el ${date(dueAt, timezone)}` : ''}. Se paga en el gimnasio; después podrás elegir otro plan.`}
        />
        <Contact gym={gym} />
      </div>
    )
  }
  if (refusal?.type === 'client-not-active') return <EmptyState title="Tu cuenta no está activa" text="Pregunta en la recepción del gimnasio." />
  if (refusal && refusal.status >= 400 && refusal.status < 500) {
    return (
      <div className="flex flex-col items-start gap-3">
        <EmptyState title="Ese plan ya no se vende en esa sede" text="Elige otro plan u otra sede." />
        <LinkButton to={toChoose}>Elegir otro plan</LinkButton>
      </div>
    )
  }
  return <Unavailable what="El valor del plan" detail="No pudimos calcularlo ahora. Intenta en un momento." />
}

function Review({ plan, branchId, figures, replaces, refusal, busy }: { plan: PagePlan; branchId: string; figures: Figures; replaces: Order | null; refusal?: FormRefusal; busy: boolean }) {
  return (
    <Form method="post" className={card}>
      <input type="hidden" name="planId" value={plan.planId} />
      <input type="hidden" name="branchId" value={branchId} />
      <input type="hidden" name="total" value={figures.total} />
      <Total figures={figures} />
      <p className="text-muted-ink">
        Si pagas hoy, va del <DateText value={figures.startsAt} /> al <DateText value={figures.endsAt} />. Empieza el día en que se registre el pago.
      </p>
      {replaces && <p className="text-muted-ink">Reemplaza tu pedido de {replaces.planName}.</p>}
      <FormMessage message={refusal?.form} />
      <div className="flex flex-col items-start gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Haciendo el pedido" tone="button" /> : 'Pedir este plan'}
        </Button>
        <p className="text-sm text-muted-ink">Todavía no se cobra nada. Te guardamos el valor por 24 horas.</p>
      </div>
    </Form>
  )
}

function Choose({ data, refusal, busy }: { data: Extract<Data, { plans: unknown }>; refusal?: FormRefusal; busy: boolean }) {
  const { gym, plans, choice, replaces } = data
  const client = useClientGym()
  const submit = useSubmit()
  const { revalidate } = useRevalidator()
  const shown = gym.status === 'ready' ? gym.data : { branches: [], currency: client.currency, enrollmentFee: 0 }
  const { plan, branchId, figures, gone } = choice

  if (!plan) {
    return (
      <>
        {gone && (
          <p role="alert" className="rounded-xl bg-warning p-4 text-warning-ink">
            El plan que elegiste ya no se ofrece en línea. Elige otro.
          </p>
        )}
        {replaces && <p className="text-muted-ink">Si eliges otro, reemplaza tu pedido de {replaces.planName}.</p>}
        <Plans
          title="Elige tu plan"
          gym={shown}
          fee={false}
          reading={{ read: plans, again: () => void revalidate() }}
          renderAction={(one) =>
            one.branchIds.length > 0 && (
              <EnrollLink planId={one.planId}>
                Elegir<span className="sr-only"> el plan {one.name}</span>
              </EnrollLink>
            )
          }
        />
      </>
    )
  }
  const branches = shown.branches.filter((branch) => plan.branchIds.includes(branch.branchId))
  return (
    <>
      <section aria-labelledby="elegido" className={card}>
        <div className="flex w-full flex-wrap items-baseline justify-between gap-3">
          <h2 id="elegido" className="text-lg wrap-anywhere">
            {plan.name}
          </h2>
          <Link to={toChoose} className="inline-flex min-h-6 items-center">
            Cambiar de plan
          </Link>
        </div>
        {plan.description && <p className="whitespace-pre-line wrap-anywhere text-muted-ink">{plan.description}</p>}
        {branches.length === 1 && <p>Sede: {branches[0].name}</p>}
        {branches.length > 1 && (
          <Form onChange={(event) => void submit(event.currentTarget, { replace: true })} className="w-full max-w-xs">
            <input type="hidden" name="plan" value={plan.planId} />
            <SelectField name="sede" label="¿En qué sede?" defaultValue={branchId ?? ''} options={[...(branchId ? [] : [['', 'Elige una sede'] as const]), ...branches.map((branch) => [branch.branchId, branch.name] as const)]} />
          </Form>
        )}
      </section>
      {branchId && figures?.status === 'ready' && <Review plan={plan} branchId={branchId} figures={figures.data} replaces={replaces} refusal={refusal} busy={busy} />}
      {figures?.status === 'failed' && <NoFigures refusal={figures.refusal} />}
    </>
  )
}

export function Component() {
  const data = useLoaderData<typeof loader>()
  const result = useActionData<FormRefusal>()
  const busy = useNavigation().state !== 'idle'
  const renewing = 'order' in data ? data.order.kind === 'RENEWAL' : data.choice.figures?.status === 'ready' && data.choice.figures.data.kind === 'RENEWAL'
  return (
    <>
      <PageHeader title={renewing ? 'Renovar tu membresía' : 'Inscribirte'} description={'order' in data && data.order.status === 'OPEN' ? <StatusBadge tone="warning">Por pagar</StatusBadge> : undefined} />
      {'order' in data ? <PlacedOrder key={data.order.orderId} first={data.order} branchName={data.branchName} refusal={result} busy={busy} /> : <Choose data={data} refusal={result} busy={busy} />}
    </>
  )
}
