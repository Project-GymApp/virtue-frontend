import { useEffect } from 'react'
import { Form, Link, replace, useActionData, useLoaderData, useLocation, useNavigation, useParams, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { FormMessage, PasswordField, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { enter } from './enter'
import { hasStoredSession, signOut } from './session'

interface Person {
  next: 'CHOOSE_PASSWORD' | 'CONFIRM' | 'ENTER'
  firstName: string
  lastName: string
  email: string
}

const ENROLL = '/mi/inscribirme'
let capability: string | null = null

const isDead = (error: unknown) => error instanceof Refusal && error.status === 401

export async function loader({ request, params }: LoaderFunctionArgs): Promise<{ person: Person | null; expired: boolean }> {
  const fromLink = new URLSearchParams(location.hash.slice(1)).get('c')
  if (fromLink) {
    const { pathname } = new URL(request.url)
    capability = fromLink
    history.replaceState(history.state, '', pathname)
    if (hasStoredSession()) await signOut({ stay: true })
    throw replace(pathname)
  }
  if (!capability) return { person: null, expired: false }
  try {
    const { data } = await api<Person>('auth', '/auth/registration/state', { session: false, body: { tenantSlug: params.slug ?? '', capability } })
    return { person: data, expired: false }
  } catch (error) {
    if (!isDead(error)) throw error
    capability = null
    return { person: null, expired: true }
  }
}

type Result = { done: true; to: string } | { expired: true } | FormRefusal

export async function action({ request, params }: ActionFunctionArgs): Promise<Result> {
  if (!capability) return { expired: true }
  const slug = params.slug ?? ''
  const secret = (await request.formData()).get('secret')?.toString()
  let confirmed: { email: string; planId?: string; branchId?: string }
  try {
    confirmed = (await api<typeof confirmed>('auth', '/auth/registration', { session: false, body: { tenantSlug: slug, capability, secret } })).data
  } catch (error) {
    if (isDead(error)) {
      capability = null
      return { expired: true }
    }
    if (error instanceof Refusal && error.status === 422) return { fields: { secret: 'Usa entre 12 y 128 caracteres.' } }
    if (error instanceof Refusal && (error.status === 503 || error.type === 'no-answer')) return { fields: {}, form: 'No pudimos terminar. Presiona otra vez: no te registrarás dos veces.' }
    return refusedOr(error)
  }
  capability = null
  const query = new URLSearchParams()
  if (confirmed.planId) query.set('plan', confirmed.planId)
  if (confirmed.branchId) query.set('sede', confirmed.branchId)
  const to = `${ENROLL}${query.size > 0 ? `?${query}` : ''}`
  if (!secret) return { done: true, to }
  try {
    await enter(slug, confirmed.email, secret, 'CLIENT')
  } catch (error) {
    if (error instanceof Refusal) return { done: true, to }
    throw error
  }
  throw replace(to)
}

function Enter({ slug, to = ENROLL, children }: { slug: string; to?: string; children: string }) {
  return (
    <Button asChild>
      <Link to={`/g/${slug}?volver=${encodeURIComponent(to)}`} className="text-white no-underline hover:text-white">
        {children}
      </Link>
    </Button>
  )
}

function Expired({ slug }: { slug: string }) {
  return (
    <>
      <AuthHeading title="Este enlace ya no sirve">
        Puede que ya lo hayas usado, que hayan pasado las 24 horas o que pidieras uno más nuevo. Si ya terminaste tu registro, entra. Si no, regístrate otra vez.
      </AuthHeading>
      <Enter slug={slug}>Entrar</Enter>
      <a href={`/gimnasio/${slug}`}>Ir a la página del gimnasio</a>
    </>
  )
}

function Confirm({ slug, person, refusal }: { slug: string; person: Person; refusal?: FormRefusal }) {
  const busy = useNavigation().state !== 'idle'
  const gym = <strong className="font-semibold text-ink">{slug}</strong>
  if (person.next === 'ENTER') {
    return (
      <>
        <AuthHeading title={`Ya tienes cuenta, ${person.firstName}`}>
          Tu correo ya entra al gimnasio {gym}. No cambiamos nada de tus datos: entra con tu contraseña de siempre.
        </AuthHeading>
        <Enter slug={slug}>Entrar</Enter>
        <Link to={`/g/${slug}/recuperar`}>Olvidé mi contraseña</Link>
      </>
    )
  }
  const choosing = person.next === 'CHOOSE_PASSWORD'
  return (
    <>
      <AuthHeading title={`Hola, ${person.firstName} ${person.lastName}`}>
        {choosing ? <>Crea tu contraseña para terminar tu registro en el gimnasio {gym}.</> : <>Ya entras al gimnasio {gym} como parte del personal. Al confirmar, también serás cliente, con la misma contraseña.</>}
      </AuthHeading>
      <Form method="post" className="flex flex-col gap-4">
        {choosing && (
          <>
            <TextField name="email" label="Entrarás con este correo" type="email" autoComplete="username" readOnly defaultValue={person.email} />
            <PasswordField
              name="secret"
              label="Contraseña"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              hint="12 caracteres o más. Una frase que recuerdes sirve."
              error={refusal?.fields.secret}
            />
          </>
        )}
        <FormMessage message={refusal?.form} />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Terminando tu registro" tone="button" /> : choosing ? 'Terminar mi registro' : 'Confirmar'}
        </Button>
      </Form>
      <p className="text-sm text-muted-ink">¿No eres tú? Cierra esta página: sin tu confirmación no se crea nada.</p>
    </>
  )
}

export function Component() {
  const { slug = '' } = useParams()
  const { person, expired } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const { hash } = useLocation()
  const { revalidate } = useRevalidator()

  useEffect(() => {
    if (hash.startsWith('#c=')) void revalidate()
  }, [hash, revalidate])

  return (
    <AuthLayout>
      {result && 'done' in result ? (
        <>
          <AuthHeading title="Registro terminado">Ya eres cliente. Entra con tu correo y tu contraseña para elegir tu plan.</AuthHeading>
          <Enter slug={slug} to={result.to}>
            Entrar
          </Enter>
        </>
      ) : expired || (result && 'expired' in result) ? (
        <Expired slug={slug} />
      ) : person ? (
        <Confirm slug={slug} person={person} refusal={result && 'fields' in result ? result : undefined} />
      ) : (
        <>
          <AuthHeading title="Abre de nuevo el enlace de tu correo">Por seguridad, el enlace no se queda en la dirección del navegador. Ábrelo otra vez desde el correo para terminar tu registro.</AuthHeading>
          <Link to={`/g/${slug}`}>Ir a entrar</Link>
        </>
      )}
    </AuthLayout>
  )
}
