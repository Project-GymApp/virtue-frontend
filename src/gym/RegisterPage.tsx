import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Accept } from '@/components/Accept'
import { AnswerField } from '@/components/AnswerField'
import { FormMessage, SelectField, TextField } from '@/components/fields'
import { MailSent } from '@/components/MailSent'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DOCUMENT_TYPES } from '@/lib/documents'
import { duration } from '@/lib/duration'
import { dateTime, money, todayIn } from '@/lib/format'
import { formRefusal, text } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { nextTry } from '@/lib/publicCall'
import { isAdult } from './adult'
import { correctRegistration, gymPage, gymPlans, register, registrationForm, type GymOnPage, type PagePlan, type RegistrationForm } from './api'
import { GymFrame } from './GymFrame'
import { NotReady } from './NoPage'
import { Contact } from './parts/Contact'
import { clientPrivacy, CLIENT_PRIVACY_VERSION } from './privacy'
import { forgetSent, keepDraft, keepSent, sentHere, takeDraft, type Sent } from './sent'
import { useRead, type Read } from './useRead'

const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const today = () => todayIn(here())

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UNDER_AGE = 'Para registrarte por tu cuenta debes tener 18 años o más. Ve al gimnasio con la persona adulta que responde por ti.'
const WRITE: Record<string, string> = {
  firstName: 'Escribe tu nombre.',
  lastName: 'Escribe tu apellido.',
  documentNumber: 'Escribe el número de tu documento.',
  birthDate: 'Escribe tu fecha de nacimiento.',
  email: 'Escribe tu correo.',
  phone: 'Escribe tu teléfono.',
}
const REVIEW: Record<string, string> = {
  firstName: 'Escribe tu nombre solo con letras.',
  lastName: 'Escribe tu apellido solo con letras.',
  documentType: 'Elige el tipo de documento.',
  documentNumber: 'Usa entre 3 y 50 letras, números o guiones.',
  birthDate: 'Revisa la fecha de nacimiento.',
  email: 'Escribe un correo válido, como marta@ejemplo.com.',
  phone: 'Escribe un teléfono con 7 números o más.',
  privacyAccepted: 'Para registrarte hace falta autorizar el uso de tus datos.',
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <legend className="float-left mb-1 w-full text-lg font-semibold tracking-[-0.02em]">{title}</legend>
      {children}
    </fieldset>
  )
}

function Privacy({ gym }: { gym: string }) {
  return (
    <details className="ml-8 text-sm">
      <summary className="inline-flex min-h-6 cursor-pointer items-center text-pine underline underline-offset-4">Leer cómo se usan tus datos</summary>
      <div className="mt-2 flex flex-col gap-3 rounded-md border border-line bg-table-head p-4">
        <p>
          <strong className="font-semibold">Borrador.</strong> Este texto todavía no está aprobado. Versión {CLIENT_PRIVACY_VERSION}.
        </p>
        {clientPrivacy(gym).map(({ title, text: paragraph }) => (
          <div key={title}>
            <p className="font-semibold">{title}</p>
            <p>{paragraph}</p>
          </div>
        ))}
      </div>
    </details>
  )
}

interface Interest {
  planId?: string
  branchId?: string
}

function interestInAddress(): Interest {
  const query = new URLSearchParams(location.search)
  return { planId: query.get('plan') ?? undefined, branchId: query.get('sede') ?? undefined }
}

function RegistrationFields({ gym, form: asked, interest, onSent }: { gym: GymOnPage; form: RegistrationForm; interest: Interest; onSent: (sent: Sent) => void }) {
  const form = useRef<HTMLFormElement>(null)
  const [draft] = useState(() => takeDraft(gym.slug))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState<{ message?: string; stale?: boolean }>({})
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const shared = (name: string) => ({ name, required: true, defaultValue: draft[name], error: errors[name] })

  function show(found: Record<string, string>) {
    setErrors(found)
    const first = [...(form.current?.elements ?? [])].find((field) => field instanceof HTMLElement && 'name' in field && String(field.name) in found)
    if (first instanceof HTMLElement) first.focus()
  }

  function check(data: FormData) {
    const found: Record<string, string> = {}
    for (const [name, message] of Object.entries(WRITE)) if (!text(data, name)) found[name] = message
    for (const field of asked.fields) if (!text(data, `fields.${field.name}`)) found[`fields.${field.name}`] = 'Hace falta este dato.'
    if (!found.email && !EMAIL.test(text(data, 'email'))) found.email = REVIEW.email
    if (!found.birthDate && !isAdult(text(data, 'birthDate'), today())) found.birthDate = UNDER_AGE
    if (!accepted) found.privacyAccepted = REVIEW.privacyAccepted
    return found
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setFailed({})
    const found = check(data)
    show(found)
    if (Object.keys(found).length > 0) return

    const email = text(data, 'email').toLowerCase()
    setBusy(true)
    try {
      const answer = await register(gym.slug, {
        ...Object.fromEntries(['firstName', 'lastName', 'documentType', 'documentNumber', 'birthDate', 'phone'].map((name) => [name, text(data, name)])),
        email,
        fields: Object.fromEntries(asked.fields.map(({ name }) => [name, text(data, `fields.${name}`)])),
        ...interest,
        privacyVersion: CLIENT_PRIVACY_VERSION,
        privacyAccepted: true,
      })
      const sent = { ...answer, email }
      keepSent(gym.slug, sent)
      onSent(sent)
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      refuse(error)
    } finally {
      setBusy(false)
    }
  }

  function refuse(error: Refusal) {
    if (error.errors.length > 0) return show(formRefusal(error, { fields: REVIEW }).fields)
    switch (error.type) {
      case 'under-age':
        return show({ birthDate: UNDER_AGE })
      case 'privacy-version-stale':
        setAccepted(false)
        setFailed({ stale: true })
        return show({ privacyAccepted: 'Este texto cambió. Carga la versión actual, léela y acéptala de nuevo.' })
      case 'page-not-found':
        return setFailed({ message: `${gym.name} acaba de quitar su página, así que no se envió nada. Lo que escribiste sigue aquí por si vuelve a activarla.` })
      case 'rate-limited':
        return setFailed({ message: `Hubo varios registros seguidos desde aquí o con este correo. Intenta de nuevo ${nextTry(error)}; no pierdes lo que escribiste si dejas la página abierta.` })
      case 'no-answer':
        return setFailed({ message: 'No recibimos respuesta. Mira tu correo antes de repetir: puede que el mensaje ya esté en camino.' })
      default:
        return setFailed({ message: formRefusal(error).form })
    }
  }

  function reloadText() {
    keepDraft(gym.slug, Object.fromEntries([...new FormData(form.current ?? undefined)].map(([name, value]) => [name, String(value)])))
    location.reload()
  }

  return (
    <form ref={form} onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-6">
      <p className="text-muted-ink">Todos los datos son obligatorios.</p>
      <Section title="Tus datos">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField {...shared('firstName')} label="Nombre" maxLength={100} autoComplete="given-name" />
          <TextField {...shared('lastName')} label="Apellido" maxLength={100} autoComplete="family-name" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField {...shared('documentType')} label="Tipo de documento" options={DOCUMENT_TYPES} />
          <TextField {...shared('documentNumber')} label="Número de documento" maxLength={50} autoComplete="off" />
        </div>
        <p className="text-sm text-muted-ink">El gimnasio te pide el documento para saber que eres tú cuando vayas y para tus recibos. No se muestra en la página.</p>
        <TextField {...shared('birthDate')} label="Fecha de nacimiento" type="date" min="1900-01-01" max={today()} autoComplete="bday" />
      </Section>
      <Section title="Cómo te contactamos">
        <TextField {...shared('email')} label="Correo" type="email" maxLength={254} autoComplete="email" hint="Ahí te llega el enlace para confirmar." />
        <TextField {...shared('phone')} label="Teléfono" type="tel" maxLength={40} autoComplete="tel" />
      </Section>
      {asked.fields.length > 0 && (
        <Section title={`Lo que pide ${gym.name}`}>
          {asked.fields.map(({ name, label, type, options }) => (
            <AnswerField key={name} {...shared(`fields.${name}`)} label={label} type={type} options={options} />
          ))}
        </Section>
      )}
      <Section title="Antes de enviar">
        <Accept name="privacyAccepted" label={`Autorizo a ${gym.name} a usar mis datos personales para atenderme como cliente`} ticked={accepted} error={errors.privacyAccepted} onTick={setAccepted}>
          <Privacy gym={gym.name} />
        </Accept>
        {failed.stale && (
          <Button type="button" variant="outline" className="self-start" onClick={reloadText}>
            Cargar el texto actual
          </Button>
        )}
      </Section>
      <FormMessage message={failed.message} />
      <div className="flex flex-col items-start gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Enviando" tone="button" /> : 'Registrarme'}
        </Button>
        <p className="text-sm text-muted-ink">El gimnasio no ve tus datos hasta que confirmes desde tu correo.</p>
      </div>
    </form>
  )
}

function Chosen({ gym, plans, planId }: { gym: GymOnPage; plans: Read<PagePlan[]>; planId?: string }) {
  const plan = plans.status === 'ready' ? plans.data.find((one) => one.planId === planId) : undefined
  if (!plan) return null
  return (
    <p className="rounded-xl bg-tint px-5 py-4 text-tint-ink">
      Te interesa <strong className="font-semibold wrap-anywhere">{plan.name}</strong>: {money(plan.basePrice, gym.currency)} por {duration(plan.durationValue, plan.durationUnit)}. Lo dejamos
      elegido para cuando entres; ahora no pagas nada.
    </p>
  )
}

function Sent({ gym, sent, onSent, onClosed }: { gym: GymOnPage; sent: Sent; onSent: (sent: Sent) => void; onClosed: () => void }) {
  const [closed, setClosed] = useState(false)
  if (closed) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-3xl">Este registro ya no espera confirmación</h1>
        <p className="text-muted-ink">Puede que ya lo hayas confirmado desde tu correo o que hayan pasado las 24 horas. Si no lo confirmaste, regístrate otra vez.</p>
        <Button onClick={onClosed}>Registrarme</Button>
      </div>
    )
  }
  return (
    <MailSent
      title="Revisa tu correo"
      email={sent.email}
      onAsk={async (email) => {
        const { expiresAt } = await correctRegistration(sent.correction, email)
        const now = { ...sent, expiresAt, email: email ?? sent.email }
        keepSent(gym.slug, now)
        onSent(now)
      }}
      onClosed={() => {
        forgetSent(gym.slug)
        setClosed(true)
      }}
    >
      <p>
        Enviamos un mensaje a <strong className="font-semibold wrap-anywhere">{sent.email}</strong>. Ábrelo para terminar tu registro en{' '}
        <strong className="font-semibold wrap-anywhere">{gym.name}</strong>.
      </p>
      <p className="text-muted-ink">El enlace sirve por 24 horas, hasta el {dateTime(sent.expiresAt, here())}. Si no lo abres, lo que escribiste se borra.</p>
    </MailSent>
  )
}

export function RegisterPage({ code }: { code: string }) {
  const page = useRead(useCallback((signal?: AbortSignal) => gymPage(code, signal), [code]))
  const form = useRead(useCallback((signal?: AbortSignal) => registrationForm(code, signal), [code]))
  const plans = useRead(useCallback((signal?: AbortSignal) => gymPlans(code, signal), [code]))
  const [interest] = useState(interestInAddress)
  const [sent, setSent] = useState(() => sentHere(code))
  const name = page.read.status === 'ready' ? page.read.data.name : undefined
  useEffect(() => {
    if (name) document.title = `Regístrate en ${name}`
  }, [name])

  if (page.read.status !== 'ready') return <NotReady reading={page} />
  if (form.read.status !== 'ready') return <NotReady reading={form} />
  const gym = page.read.data
  const showSent = (now: Sent | null) => {
    setSent(now)
    scrollTo(0, 0)
  }
  return (
    <GymFrame gym={gym}>
      <div className="mx-auto flex max-w-[40rem] flex-col gap-8 px-5 py-10">
        {sent ? (
          <Sent gym={gym} sent={sent} onSent={setSent} onClosed={() => showSent(null)} />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-3xl wrap-anywhere">Regístrate en {gym.name}</h1>
              <p className="text-muted-ink">Llena estos datos y confirma desde tu correo. Después entras, eliges tu plan y reservas tus clases.</p>
            </div>
            <Chosen gym={gym} plans={plans.read} planId={interest.planId} />
            <RegistrationFields gym={gym} form={form.read.data} interest={interest} onSent={showSent} />
            <p className="text-sm text-muted-ink">
              ¿Ya eres cliente? <a href={`/g/${gym.slug}`}>Entra con tu correo</a>.
            </p>
            <Contact gym={gym} />
          </>
        )}
      </div>
    </GymFrame>
  )
}
