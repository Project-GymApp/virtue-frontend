import { Form, Link, replace, useActionData, useLoaderData, useNavigation, useParams, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { FormMessage, PasswordField, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { enter } from './enter'
import { homeOf } from './guards'
import { RecoverySent } from './RecoverySent'
import { requestRecovery, type RecoveryResult } from './recovery'
import { getSession, hasStoredSession, signOut } from './session'

// `/g/:slug/set-password?c=…` — the address Notification's activation and recovery emails link to; it
// must not move. The capability is read into memory and taken out of the address at
// once, with a replace, so neither history nor a Referer keeps it.

let capability: string | null = null
/** Whose session this page closed, to say so: an email, '' when unknown, null when none was open. */
let closedSession: string | null = null

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const fromLink = url.searchParams.get('c')
  if (fromLink) {
    capability = fromLink
    closedSession = null
    // The link may be someone else's, at a shared desk: the open session ends first.
    if (hasStoredSession()) {
      closedSession = getSession().email ?? ''
      await signOut({ stay: true })
    }
    throw replace(url.pathname)
  }
  return { hasCapability: capability !== null, closedSession }
}

type Result = { done: true } | { expired: true } | RecoveryResult

export async function action({ request, params }: ActionFunctionArgs): Promise<Result> {
  const form = await request.formData()
  const slug = params.slug ?? ''
  const email = String(form.get('email') ?? '').trim()
  const secret = String(form.get('secret') ?? '')
  if (form.get('intent') === 'recover') return requestRecovery(slug, email)
  if (!capability) return { expired: true }
  try {
    await api('auth', '/auth/secret', {
      session: false,
      body: { tenantSlug: slug, capability, email, secret },
    })
  } catch (error) {
    if (error instanceof Refusal && error.status === 401) {
      capability = null
      return { expired: true }
    }
    if (error instanceof Refusal && error.status === 422) return { fields: { secret: 'Usa entre 12 y 128 caracteres.' } }
    return refusedOr(error)
  }
  capability = null
  closedSession = null
  // Whoever just proved the email and chose the password goes in. A person who is staff and client still
  // chooses, and a sign-in that gives no answer is tried from the page (015 R-1117).
  try {
    await enter(slug, email, secret)
  } catch (error) {
    if (error instanceof Refusal) return { done: true }
    throw error
  }
  throw replace(homeOf())
}

function Expired({ slug, refusal }: { slug: string; refusal?: FormRefusal }) {
  const busy = useNavigation().state !== 'idle'
  return (
    <>
      <AuthHeading title="Este enlace ya no sirve">
        Puede que ya lo hayas usado, que haya pasado mucho tiempo o que te enviaran uno más nuevo. Pide otro y usa el último que te llegue.
      </AuthHeading>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intent" value="recover" />
        <TextField name="email" label="Correo" type="email" required autoComplete="username" />
        <FormMessage message={refusal?.form} />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Enviando" tone="button" /> : 'Enviarme otro enlace'}
        </Button>
      </Form>
      <Link to={`/g/${slug}`}>Ir a entrar</Link>
    </>
  )
}

export function Component() {
  const { slug = '' } = useParams()
  const { hasCapability, closedSession: closed } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state !== 'idle'
  const gym = <strong className="font-semibold text-ink">{slug}</strong>

  if (result && 'done' in result) {
    return (
      <AuthLayout>
        <AuthHeading title="Contraseña creada">Ya puedes entrar a {gym} con tu correo y tu contraseña nueva.</AuthHeading>
        <Button asChild>
          <Link to={`/g/${slug}`} className="text-white no-underline hover:text-white">
            Entrar
          </Link>
        </Button>
      </AuthLayout>
    )
  }
  if (result && 'sentTo' in result) {
    return (
      <AuthLayout>
        <RecoverySent email={result.sentTo} slug={slug} />
      </AuthLayout>
    )
  }
  if (result && ('expired' in result || ('fields' in result && !hasCapability))) {
    return (
      <AuthLayout>
        <Expired slug={slug} refusal={'fields' in result ? result : undefined} />
      </AuthLayout>
    )
  }
  if (!hasCapability) {
    // Reloaded: the capability left the address on arrival and memory with the reload.
    return (
      <AuthLayout>
        <AuthHeading title="Abre de nuevo el enlace de tu correo">
          Por seguridad, el enlace no se queda en la dirección del navegador. Ábrelo otra vez desde el correo para crear tu contraseña.
        </AuthHeading>
        <Link to={`/g/${slug}`}>Ir a entrar</Link>
      </AuthLayout>
    )
  }

  const refusal = result && 'fields' in result ? result : undefined
  return (
    <AuthLayout>
      {closed !== null && (
        <output className="block rounded-md bg-tint px-4 py-3 text-sm text-tint-ink">
          Cerramos la sesión {closed ? `de ${closed} ` : 'que estaba abierta '}en este equipo para que puedas crear tu contraseña.
        </output>
      )}
      <AuthHeading title="Crea tu contraseña">Con ella entrarás al gimnasio {gym}.</AuthHeading>
      <Form method="post" className="flex flex-col gap-4">
        <TextField name="email" label="Confirma tu correo" type="email" required autoComplete="username" error={refusal?.fields.email} />
        <PasswordField
          name="secret"
          label="Contraseña nueva"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          hint="12 caracteres o más. Una frase que recuerdes sirve."
          error={refusal?.fields.secret}
        />
        <FormMessage message={refusal?.form} />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar contraseña'}
        </Button>
      </Form>
    </AuthLayout>
  )
}
