import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { CheckboxField, FormMessage, SelectField, TextField } from '@/components/fields'
import { FieldError, Loader, Skeleton, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DOCUMENT_TYPES } from '@/lib/documents'
import { formRefusal, text } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { call, nextTry, type Period, type SignupOptions } from './api'
import { price } from './price'
import { keepDraft, keepSent, sentHere, takeDraft, type Draft, type Sent } from './sent'
import { SentPage } from './SentPage'
import { SHORT_CODE, shortCodeFrom } from './shortCode'
import { SiteFrame } from './SiteFrame'
import { PRIVACY, TERMS } from './texts'
import { useOptions } from './useOptions'

// `/registro`: 010's sign-up form. A refusal shows beside what caused it and nothing written is lost (FR-010).

type Errors = Record<string, string>
type Availability = 'none' | 'malformed' | 'checking' | 'free' | 'taken' | 'unknown'

const PERIODS: Record<Period, string> = { MONTHLY: 'Mes a mes', YEARLY: 'Por año' }
const REQUIRED: Record<string, string> = {
  gymName: 'Escribe el nombre del gimnasio.',
  slug: 'Escribe un código corto.',
  firstName: 'Escribe tu nombre.',
  lastName: 'Escribe tu apellido.',
  email: 'Escribe tu correo.',
  documentNumber: 'Escribe el número de tu documento.',
}
const CODE_RULE = 'Usa entre 3 y 40 letras, números o guiones; sin espacios ni tildes.'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Whether the code can be used, asked 400 ms after the last key. "No pudimos comprobarlo" is never "disponible". */
function useAvailability(slug: string): Availability {
  const [answer, setAnswer] = useState<{ slug: string; is: Availability }>({ slug: '', is: 'none' })
  const askable = SHORT_CODE.test(slug)
  useEffect(() => {
    if (!askable) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      call<{ available: boolean }>(`/slugs/${encodeURIComponent(slug)}/availability`, { signal: abort.signal }).then(
        ({ available }) => setAnswer({ slug, is: available ? 'free' : 'taken' }),
        () => abort.signal.aborted || setAnswer({ slug, is: 'unknown' }),
      )
    }, 400)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [slug, askable])
  if (!slug) return 'none'
  if (!askable) return 'malformed'
  return answer.slug === slug ? answer.is : 'checking'
}

const AVAILABILITY: Record<Availability, string> = {
  none: '',
  malformed: '',
  checking: 'Comprobando si está disponible',
  free: 'Disponible.',
  taken: '',
  unknown: 'No pudimos comprobar si está disponible. Puedes seguir: se revisa otra vez al enviar.',
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <legend className="float-left mb-1 w-full text-lg font-semibold tracking-[-0.02em]">{title}</legend>
      {children}
    </fieldset>
  )
}

function PlanChoice({ plans, chosen, period, error, onPlan, onPeriod }: { plans: SignupOptions['plans']; chosen: string; period: Period; error?: string; onPlan: (id: string) => void; onPeriod: (period: Period) => void }) {
  return (
    <Section title="Plan">
      <p className="text-sm text-muted-ink">Por ahora no se cobra. Puedes cambiar de plan después.</p>
      <div className="flex flex-col gap-2">
        {plans.map((plan, i) => (
          <label key={plan.id} className="flex cursor-pointer items-start gap-3 rounded-md border border-line-strong p-3 has-checked:border-pine has-checked:bg-tint">
            <input
              type="radio"
              name="planId"
              id={i === 0 ? 'campo-planId' : undefined}
              value={plan.id}
              checked={plan.id === chosen}
              onChange={() => onPlan(plan.id)}
              aria-describedby={error ? 'campo-planId-error' : undefined}
              className="mt-0.5 size-5 flex-none accent-pine"
            />
            <span className="min-w-0 flex-1">
              {plan.name}
              <br />
              <span className="text-sm">
                {price(plan.monthlyPrice, plan.currency)} al mes · {price(plan.yearlyPrice, plan.currency)} al año
              </span>
            </span>
          </label>
        ))}
        <FieldError id="campo-planId-error" message={error} />
      </div>
      <SelectField name="period" label="Período" value={period} onChange={(event) => onPeriod(event.target.value as Period)} options={Object.entries(PERIODS)} />
    </Section>
  )
}

/** A text to accept: an explicit act, never ticked beforehand (FR-008). */
function Accept({ name, href, label, ticked, error, onTick }: { name: string; href: string; label: string; ticked: boolean; error?: string; onTick: (ticked: boolean) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <CheckboxField
        name={name}
        checked={ticked}
        onChange={(event) => onTick(event.target.checked)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `campo-${name}-error` : undefined}
        label={label}
      />
      <a href={href} target="_blank" rel="noreferrer" className="ml-8 inline-flex min-h-6 items-center self-start text-sm">
        Leer el texto (se abre en otra pestaña)
      </a>
      <FieldError id={`campo-${name}-error`} message={error} />
    </div>
  )
}

function SignupForm({ options, draft, readAgain, onSent }: { options: SignupOptions; draft: Draft; readAgain: () => void; onSent: (sent: Sent) => void }) {
  const form = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState<{ message?: string; stale?: boolean }>({})
  const [busy, setBusy] = useState(false)
  const [planId, setPlanId] = useState(draft.planId ?? '')
  const [period, setPeriod] = useState<Period>(draft.period === 'YEARLY' ? 'YEARLY' : 'MONTHLY')
  const [ticked, setTicked] = useState({ terms: false, privacy: false })
  const [slug, setSlug] = useState(draft.slug ?? '')
  const written = useRef(Boolean(draft.slug))
  const availability = useAvailability(slug)
  // The only plan needs no choosing; one withdrawn since is no longer chosen.
  const chosen = options.plans.length === 1 ? options.plans[0].id : options.plans.some((plan) => plan.id === planId) ? planId : ''

  const slugError = availability === 'taken' ? 'Ese código no está disponible. Prueba otro.' : (errors.slug || (availability === 'malformed' ? CODE_RULE : undefined))

  function show(found: Errors) {
    setErrors(found)
    const first = [...(form.current?.elements ?? [])].find((field) => field instanceof HTMLElement && 'name' in field && String(field.name) in found)
    if (first instanceof HTMLElement) first.focus()
  }

  function check(data: FormData): Errors {
    const found: Errors = {}
    if (!chosen) found.planId = 'Elige un plan.'
    for (const [name, message] of Object.entries(REQUIRED)) if (!text(data, name)) found[name] = message
    if (!found.slug && !SHORT_CODE.test(slug)) found.slug = CODE_RULE
    if (!found.email && !EMAIL.test(text(data, 'email'))) found.email = 'Escribe un correo válido, como marta@ejemplo.com.'
    if (!ticked.terms) found.terms = 'Para registrarte hace falta aceptar los términos.'
    if (!ticked.privacy) found.privacy = 'Para registrarte hace falta autorizar el tratamiento de tus datos.'
    return found
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setFailed({})
    const found = check(data)
    show(found)
    if (Object.keys(found).length > 0 || availability === 'taken') return

    const [gymName, email] = [text(data, 'gymName'), text(data, 'email').toLowerCase()]
    const setting = options.countrySettings[Number(data.get('country') ?? 0)] ?? options.countrySettings[0]
    setBusy(true)
    try {
      const { correction, expiresAt } = await call<Pick<Sent, 'correction' | 'expiresAt'>>('/signups', {
        body: {
          gymName,
          slug,
          currency: setting?.currency,
          timezone: setting?.timezone,
          owner: { firstName: text(data, 'firstName'), lastName: text(data, 'lastName'), email, documentType: text(data, 'documentType'), documentNumber: text(data, 'documentNumber') },
          planId: chosen,
          period,
          termsVersion: TERMS.version,
          privacyVersion: PRIVACY.version,
        },
      })
      const sent = { correction, expiresAt, email, gymName }
      keepSent(sent)
      onSent(sent)
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      refuse(error)
    } finally {
      setBusy(false)
    }
  }

  function refuse(error: Refusal) {
    const stale = 'Este texto cambió. Carga la versión actual, léela y acéptala de nuevo.'
    switch (error.type) {
      case 'slug-taken':
        return show({ slug: 'Ese código no está disponible. Prueba otro.' })
      case 'plan-not-offered':
        readAgain()
        setPlanId('')
        return show({ planId: 'Ese plan ya no se ofrece. Estos son los de ahora.' })
      case 'terms-version-stale':
        setTicked((now) => ({ ...now, terms: false }))
        setFailed({ stale: true })
        return show({ terms: stale })
      case 'privacy-version-stale':
        setTicked((now) => ({ ...now, privacy: false }))
        setFailed({ stale: true })
        return show({ privacy: stale })
      case 'rate-limited':
        return setFailed({ message: `Hubo varios registros seguidos desde aquí o con este correo. Intenta de nuevo ${nextTry(error)}; no pierdes lo que escribiste si dejas la página abierta.` })
      case 'no-answer':
        return setFailed({ message: 'No recibimos respuesta. Mira tu correo antes de repetir: puede que el mensaje ya esté en camino.' })
      default:
        return setFailed({ message: error.status === 400 ? 'Hay un dato que no pudimos aceptar. Revisa el correo y los nombres.' : formRefusal(error).form })
    }
  }

  /** The page again with the texts published now, and everything written still in it. */
  function reloadTexts() {
    const data = new FormData(form.current ?? undefined)
    keepDraft({ ...Object.fromEntries([...data].map(([name, value]) => [name, String(value)])), slug, planId: chosen, period })
    location.reload()
  }

  return (
    <form ref={form} onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-6">
      <PlanChoice plans={options.plans} chosen={chosen} period={period} error={errors.planId} onPlan={setPlanId} onPeriod={setPeriod} />

      <Section title="Tu gimnasio">
        <TextField
          name="gymName"
          label="Nombre del gimnasio"
          required
          maxLength={120}
          autoComplete="organization"
          defaultValue={draft.gymName}
          error={errors.gymName}
          onChange={(event) => {
            if (!written.current) setSlug(shortCodeFrom(event.target.value))
          }}
        />
        <div className="flex flex-col gap-1.5">
          <TextField
            name="slug"
            label="Código corto"
            required
            maxLength={40}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={slug}
            error={slugError}
            onChange={(event) => {
              const code = event.target.value.trim()
              written.current = code !== ''
              setSlug(code)
              setErrors((now) => ({ ...now, slug: '' }))
            }}
            hint="Tu equipo y tus clientes lo escriben para entrar."
          />
          <p className="text-sm wrap-anywhere text-muted-ink">
            Tu gimnasio entrará en{' '}
            <span className="font-medium text-ink">
              {location.host}/g/{slug || 'tu-codigo'}
            </span>
          </p>
          <output className="text-sm font-medium empty:hidden">{AVAILABILITY[availability]}</output>
        </div>
        {options.countrySettings.length > 1 && (
          <SelectField name="country" label="País" defaultValue={draft.country} options={options.countrySettings.map((setting, i) => [String(i), `${setting.label} (${setting.currency})`] as const)} />
        )}
      </Section>

      <Section title="Tus datos">
        <p className="text-sm text-muted-ink">Quien registra el gimnasio queda con todos los permisos y puede invitar al resto del equipo.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="firstName" label="Nombre" required maxLength={80} autoComplete="given-name" defaultValue={draft.firstName} error={errors.firstName} />
          <TextField name="lastName" label="Apellido" required maxLength={80} autoComplete="family-name" defaultValue={draft.lastName} error={errors.lastName} />
        </div>
        <TextField
          name="email"
          label="Correo"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          hint="Ahí te llega el enlace para confirmar."
          defaultValue={draft.email}
          error={errors.email}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="documentType" label="Tipo de documento" options={DOCUMENT_TYPES} defaultValue={draft.documentType} />
          <TextField name="documentNumber" label="Número de documento" required maxLength={40} autoComplete="off" defaultValue={draft.documentNumber} error={errors.documentNumber} />
        </div>
        <p className="text-sm text-muted-ink">Pedimos tu documento porque en Virtue cada persona del equipo se identifica con el suyo, y tú serás la primera. No lo mostramos en el sitio.</p>
      </Section>

      <Section title="Antes de enviar">
        <Accept
          name="terms"
          href="/terminos"
          label="Acepto los términos del servicio"
          ticked={ticked.terms}
          error={errors.terms}
          onTick={(terms) => setTicked((now) => ({ ...now, terms }))}
        />
        <Accept
          name="privacy"
          href="/datos-personales"
          label="Autorizo el tratamiento de mis datos personales"
          ticked={ticked.privacy}
          error={errors.privacy}
          onTick={(privacy) => setTicked((now) => ({ ...now, privacy }))}
        />
        {failed.stale && (
          <Button type="button" variant="outline" className="self-start" onClick={reloadTexts}>
            Cargar los textos actuales
          </Button>
        )}
      </Section>

      <FormMessage message={failed.message} />
      <div className="flex flex-col items-start gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Enviando" tone="button" /> : 'Registrar mi gimnasio'}
        </Button>
        <p className="text-sm text-muted-ink">Nada se crea hasta que confirmes desde tu correo.</p>
      </div>
    </form>
  )
}

/** The plan and period a card of the site chose: `?plan=…&periodo=YEARLY`. */
function chosenInAddress(): Draft {
  const query = new URLSearchParams(location.search)
  return { planId: query.get('plan') ?? '', period: query.get('periodo') === 'YEARLY' ? 'YEARLY' : 'MONTHLY' }
}

function Form({ onSent }: { onSent: (sent: Sent) => void }) {
  const { options, read } = useOptions()
  const [draft] = useState(() => takeDraft() ?? chosenInAddress())
  // While the plans are read again the form stays, with what is written in it.
  const [last, setLast] = useState<SignupOptions>()
  if (options.status === 'ready' && options !== last) setLast(options)

  if (last && last.plans.length > 0) return <SignupForm options={last} draft={draft} readAgain={read} onSent={onSent} />
  if (last) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-6">
        <h2 className="text-lg">El registro todavía no está abierto</h2>
        <p className="text-muted-ink">
          Aún no hay planes para elegir. Si tu gimnasio ya usa Virtue, <a href="/entrar">entra con su código</a>.
        </p>
      </div>
    )
  }
  if (options.status === 'failed') {
    return (
      <div className="flex flex-col items-start gap-3">
        <Unavailable what="Registro" detail="No pudimos leer los planes. Intenta de nuevo en un momento." />
        <Button variant="outline" onClick={read}>
          Intentar de nuevo
        </Button>
      </div>
    )
  }
  return <Skeleton rows={6} label="Cargando el formulario" />
}

const Heading = () => (
  <div className="flex flex-col gap-2">
    <h1 className="text-3xl">Registra tu gimnasio</h1>
    <p className="text-muted-ink">Llena estos datos y confirma desde tu correo. Toma unos minutos.</p>
  </div>
)

function Signup() {
  const [sent, setSent] = useState(sentHere)

  const showSent = (now: Sent | null) => {
    setSent(now)
    scrollTo(0, 0)
  }
  if (sent) return <SentPage sent={sent} onSent={setSent} onClosed={() => showSent(null)} />
  return (
    <>
      <Heading />
      <Form onSent={showSent} />
    </>
  )
}

const never = () => () => {}

export function SignupPage() {
  // The built page is written without a browser: what this tab holds is known only once it runs.
  const inBrowser = useSyncExternalStore(never, () => true, () => false)
  return (
    <SiteFrame>
      <div className="mx-auto flex max-w-[40rem] flex-col gap-8 px-5 py-10">
        {inBrowser ? (
          <Signup />
        ) : (
          <>
            <Heading />
            <Skeleton rows={6} label="Cargando el formulario" />
          </>
        )}
      </div>
    </SiteFrame>
  )
}
