import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { FormMessage, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText } from '@/components/values'
import { duration } from '@/lib/duration'
import { money } from '@/lib/format'
import { formRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useShellData } from '@/shell/gymContext'
import { documentOf, type Client } from '@/features/clients/api'
import { enroll, paymentFrom, preview, renew, type Figures, type Kind, type Paid, type PaymentMethod, type Plan, type PlanSale, type RenewBody, type StaffOrder } from './api'
import { PaymentFields } from './PaymentFields'
import { QuotePanel } from './QuotePanel'
import { LeaveUnsure, SaleProgress } from './SaleNotice'
import type { Outcome } from './saleAttempt'
import { useHeldQuote } from './useHeldQuote'
import { useSaleAttempt } from './useSaleAttempt'

const REFUSED: Record<string, string> = {
  'already-enrolled': 'Ya está inscrito en el gimnasio: renueva su membresía.',
  'not-enrolled': 'Aún no está inscrito: inscríbelo primero.',
  'renewal-pending': 'Ya tiene una renovación pendiente de pago: cóbrala.',
  'quote-used': 'Esta cotización ya se usó en otra venta. Revisa la ficha del cliente antes de cobrar.',
  'amount-mismatch': 'El valor no coincide con lo cotizado. Vuelve a ir a cobrar.',
  'payment-method-not-active': 'Esa forma de pago ya no está activa; elige otra.',
  'plan-not-offered': 'Ese plan ya no se vende en esta sede.',
  'plan-archived': 'Ese plan ya no se vende.',
  'client-not-active': 'El cliente está inactivo: reactívalo para venderle.',
  'order-not-open': 'Su pedido de la web ya no está abierto. Elige el plan y sigue con la venta.',
  'quote-mismatch': 'Su pedido de la web no sirve para esta venta. Elige el plan y sigue sin él.',
}

type Result = Partial<Paid> & { chargeId?: string }
type Body = ({ quoteId: string } & ReturnType<typeof paymentFrom> & { amount: number }) | RenewBody

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden="true">
        <h2 className="text-lg">{title}</h2>
        {hint && <p className="text-sm text-muted-ink">{hint}</p>}
      </div>
      {children}
    </fieldset>
  )
}

function Choice({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-control cursor-pointer items-center gap-3 rounded-md border border-line-strong px-3 py-2 has-checked:border-pine has-checked:bg-tint">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} />
      <span className="flex flex-1 flex-wrap items-baseline justify-between gap-2">{children}</span>
    </label>
  )
}

function WebOrder({ order, branchName, locked, onDecline }: { order: StaffOrder; branchName?: string; locked: boolean; onDecline: () => void }) {
  return (
    <section aria-labelledby="pedido" className="flex flex-col gap-3 rounded-xl border border-line bg-tint p-5 text-tint-ink">
      <h2 id="pedido" className="text-lg">
        Pedido hecho en la web
      </h2>
      <p>
        <strong>{order.planName}</strong>
        {branchName && ` en ${branchName}`}, <span className="figures">{money(order.total, order.currency)}</span>
      </p>
      <p className="text-sm">
        La venta usa el plan, la sede y el precio del pedido. Se lo guardamos hasta el <DateText value={order.holdsUntil} withTime />.
      </p>
      {order.status !== 'OPEN' && (
        <p role="alert" className="rounded-lg bg-warning px-4 py-3 text-sm text-warning-ink">
          Hay un pago en línea de este pedido en camino. Si lo cobras aquí también, tendrás que devolver uno de los dos.
        </p>
      )}
      <Button type="button" variant="outline" className="self-start" disabled={locked} onClick={onDecline}>
        Vender otra cosa
      </Button>
    </section>
  )
}

interface Props {
  kind: Kind
  client: Client
  branchId: string | null
  plans: Plan[]
  methods: PaymentMethod[]
  order?: StaffOrder
}

export function SaleForm({ kind, client, branchId, plans, methods, order }: Props) {
  const { branches, gym } = useShellData()
  const [, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const [planId, setPlanId] = useState('')
  const [codeDraft, setCodeDraft] = useState('')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string>()
  const [figures, setFigures] = useState<Figures | null>(null)
  const [message, setMessage] = useState<string>()
  const [onAccount, setOnAccount] = useState(false)
  const [activeUntil, setActiveUntil] = useState<string>()
  const [quoting, setQuoting] = useState(false)
  const looking = useRef<AbortController>(null)
  const branchChoices = useRef<HTMLDivElement>(null)
  const choseBranch = (useLocation().state as { choseBranch?: boolean } | null)?.choseBranch
  useEffect(() => {
    if (choseBranch) branchChoices.current?.querySelector<HTMLInputElement>('input:checked')?.focus()
  }, [choseBranch])

  const withoutOrder = () => {
    if (order) setSearchParams({ pedido: 'no', sede: order.branchId }, { replace: true })
  }
  const refused = (refusal: Refusal) => {
    setMessage(formRefusal(refusal, { types: REFUSED }).form)
    if (refusal.type === 'order-not-open' || refusal.type === 'quote-mismatch') withoutOrder()
  }
  const quote = useHeldQuote(refused)
  const attempt = useSaleAttempt<Body, Result>(`${kind === 'ENROLLMENT' ? 'inscribir' : 'renovar'}:${client.clientId}`, (body, key) =>
    'payNow' in body || 'onAccount' in body ? renew(body, key) : enroll(body, key),
  )
  const plan = plans.find((p) => p.planId === planId)
  const held = quote.held
  const sending = attempt.state.name === 'sending'

  async function look(next: { planId: string; code: string }) {
    looking.current?.abort()
    const controller = new AbortController()
    looking.current = controller
    setMessage(undefined)
    if (!branchId || !next.planId) return
    const sale: PlanSale = { kind, clientId: client.clientId, branchId, planId: next.planId, code: next.code || undefined }
    try {
      setFigures(await preview(sale, controller.signal))
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof Refusal && error.type === 'invalid-code') {
        setCodeError(`El código ${next.code} no es válido. Puedes seguir sin él.`)
        setCode('')
        return look({ planId: next.planId, code: '' })
      }
      setFigures(null)
      if (error instanceof Refusal) refused(error)
      else throw error
    }
  }

  async function goCharge() {
    if (!order && (!branchId || !planId)) return
    setQuoting(true)
    setMessage(undefined)
    try {
      await quote.take(
        order ? { kind, clientId: client.clientId, orderId: order.orderId } : { kind, clientId: client.clientId, branchId: String(branchId), planId, code: code || undefined },
      )
    } catch (error) {
      if (error instanceof Refusal) refused(error)
      else throw error
    } finally {
      setQuoting(false)
    }
  }

  async function finish(outcome: Outcome<Result> | undefined) {
    if (!outcome) return
    if (outcome.name === 'done') {
      const { paymentId } = outcome.result
      await navigate(paymentId ? `/pagos/${paymentId}/recibo` : `/clientes/${client.clientId}`)
    } else if (outcome.name === 'expired') {
      await quote.again()
    } else if (outcome.name === 'refused') {
      const { refusal } = outcome
      if (refusal.type === 'membership-still-active' && kind === 'RENEWAL') {
        setActiveUntil(String(refusal.extensions.endsAt ?? ''))
        setOnAccount(true)
      } else refused(refusal)
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!held) return
    const { quoteId, total } = held.quote
    const payment = { ...paymentFrom(new FormData(event.currentTarget)), amount: total }
    const body: Body = kind === 'ENROLLMENT' ? { quoteId, ...payment } : onAccount ? { quoteId, onAccount: {} } : { quoteId, payNow: payment }
    void attempt.confirm(body).then(finish)
  }

  const branchName = branches.find((b) => b.branchId === branchId)?.name
  const shown = held?.quote ?? figures
  const total = held ? money(held.quote.total, held.quote.currency) : ''

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-5">
        {order && <WebOrder order={order} branchName={branchName} locked={!!held || sending} onDecline={withoutOrder} />}
        <fieldset disabled={!!held || sending} className="flex flex-col gap-5">
          {!order && (
            <>
              <Section title="Sede">
                <div ref={branchChoices} className="grid gap-2 sm:grid-cols-2">
                  {branches.map((branch) => (
                    <Choice
                      key={branch.branchId}
                      name="sede"
                      value={branch.branchId}
                      checked={branch.branchId === branchId}
                      onChange={() => setSearchParams((now) => ({ ...Object.fromEntries(now), sede: branch.branchId }), { replace: true, state: { choseBranch: true } })}
                    >
                      {branch.name}
                    </Choice>
                  ))}
                </div>
              </Section>

              <Section title="Plan" hint={branchName ? `Solo los que se venden en ${branchName}.` : 'Elige primero la sede.'}>
                {branchId && plans.length === 0 && <p className="text-muted-ink">Ningún plan se vende en esta sede.</p>}
                <div className="flex flex-col gap-2">
                  {plans.map((option) => (
                    <Choice
                      key={option.planId}
                      name="plan"
                      value={option.planId}
                      checked={option.planId === planId}
                      onChange={() => {
                        setPlanId(option.planId)
                        void look({ planId: option.planId, code })
                      }}
                    >
                      <span className="font-medium">{option.name}</span>
                      <span className="flex gap-3 text-sm text-muted-ink">
                        <span className="figures">{money(option.basePrice, gym.currency)}</span>
                        <span>{duration(option.durationValue, option.durationUnit)}</span>
                      </span>
                    </Choice>
                  ))}
                </div>
              </Section>

              <Section title="Código de promoción">
                <div className="flex items-end gap-2">
                  <TextField
                    name="codigo"
                    label="Código"
                    className="flex-1"
                    value={codeDraft}
                    autoComplete="off"
                    onChange={(event) => setCodeDraft(event.target.value.toUpperCase())}
                    error={codeError}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!planId || codeDraft.trim() === ''}
                    onClick={() => {
                      setCodeError(undefined)
                      setCode(codeDraft.trim())
                      void look({ planId, code: codeDraft.trim() })
                    }}
                  >
                    Aplicar
                  </Button>
                </div>
              </Section>

            </>
          )}

          {kind === 'RENEWAL' && (
            <Section title="Cuándo se paga">
              <div className="grid gap-2 sm:grid-cols-2">
                <Choice name="cuando" value="ahora" checked={!onAccount} onChange={() => setOnAccount(false)}>
                  Ahora
                </Choice>
                <Choice name="cuando" value="a-cuenta" checked={onAccount} onChange={() => setOnAccount(true)}>
                  A cuenta
                </Choice>
              </div>
            </Section>
          )}
        </fieldset>

        {held && !onAccount && (
          <form id="venta" onSubmit={confirm} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
            <h2 className="text-lg">Pago</h2>
            <PaymentFields methods={methods} />
            <p className="text-sm text-muted-ink">Se cobra exactamente el total que calculó el sistema.</p>
          </form>
        )}
        {held && onAccount && <form id="venta" onSubmit={confirm} hidden />}
      </div>

      <QuotePanel clientName={`${client.firstName} ${client.lastName}`} document={documentOf(client)} planName={order?.planName ?? plan?.name} figures={shown}>
        <FormMessage message={message} />
        {activeUntil && (
          <div role="alert" className="flex flex-col gap-1 rounded-lg bg-warning px-4 py-3 text-warning-ink">
            <p className="font-semibold">No se puede cobrar ahora.</p>
            <p className="text-sm">
              Su membresía actual vence el <DateText value={activeUntil} />. Renuévala a cuenta: queda un cargo pendiente.
            </p>
          </div>
        )}
        {held?.changedFrom != null && (
          <p role="alert" className="rounded-lg bg-warning px-4 py-3 text-sm text-warning-ink">
            El gimnasio cambió el precio. Antes era {money(held.changedFrom, held.quote.currency)}.
          </p>
        )}
        <SaleProgress state={attempt.state} onRetry={() => void attempt.retry().then(finish)} />

        {attempt.state.name !== 'unknown' &&
          (held ? (
            <div className="flex flex-col gap-2">
              <Button type="submit" form="venta" disabled={sending}>
                {sending ? <Loader label="Confirmando" tone="button" /> : onAccount ? 'Renovar a cuenta' : held.changedFrom != null ? `Cobrar ${total}` : `Registrar pago ${total}`}
              </Button>
              <Button type="button" variant="ghost" disabled={sending} onClick={quote.drop}>
                Cambiar
              </Button>
            </div>
          ) : (
            <Button type="button" disabled={(!order && !figures) || quoting} onClick={() => void goCharge()}>
              {quoting ? <Loader label="Cotizando" tone="button" /> : 'Ir a cobrar'}
            </Button>
          ))}
        <Button asChild variant="link" className="self-start px-0">
          <Link to={`/clientes/${client.clientId}`}>Volver a la ficha</Link>
        </Button>
      </QuotePanel>
      <LeaveUnsure blocker={attempt.blocker} />
    </div>
  )
}
