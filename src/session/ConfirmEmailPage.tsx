import { Form, Link, replace, useActionData, useLoaderData, useNavigation, useParams, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { FormMessage } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { hasStoredSession, signOut } from './session'

// `/g/:slug/confirm-email?c=…` — where Notification's email-change link points (013 US7); it must not
// move. As on set-password, the capability leaves the address at once and lives only in memory.

let capability: string | null = null

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const fromLink = url.searchParams.get('c')
  if (fromLink) {
    capability = fromLink
    // Confirming ends every session of the person anyway; this one closes now.
    if (hasStoredSession()) await signOut({ stay: true })
    throw replace(url.pathname)
  }
  return { hasCapability: capability !== null }
}

type Result = { done: true } | { expired: true } | FormRefusal

export async function action({ params }: ActionFunctionArgs): Promise<Result> {
  if (!capability) return { expired: true }
  try {
    await api('auth', '/auth/email-change/confirm', { session: false, body: { tenantSlug: params.slug ?? '', capability } })
  } catch (error) {
    if (error instanceof Refusal && error.status === 410) {
      capability = null
      return { expired: true }
    }
    return refusedOr(error)
  }
  capability = null
  return { done: true }
}

export function Component() {
  const { slug = '' } = useParams()
  const { hasCapability } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state !== 'idle'
  const enter = <Link to={`/g/${slug}`}>Ir a entrar</Link>

  if (result && 'done' in result) {
    return (
      <AuthLayout>
        <AuthHeading title="Correo cambiado">Desde ahora entras con tu correo nuevo y la misma contraseña.</AuthHeading>
        <Button asChild>
          <Link to={`/g/${slug}`} className="text-white no-underline hover:text-white">
            Entrar
          </Link>
        </Button>
      </AuthLayout>
    )
  }
  if (result && 'expired' in result) {
    return (
      <AuthLayout>
        <AuthHeading title="Este enlace ya no sirve">
          Puede que ya lo hayas usado, que haya pasado mucho tiempo, que pidieras otro cambio después o que ese correo ya lo use otra persona
          en el gimnasio. Sigues entrando con tu correo de antes; desde tu perfil puedes pedir el cambio otra vez.
        </AuthHeading>
        {enter}
      </AuthLayout>
    )
  }
  if (!hasCapability) {
    return (
      <AuthLayout>
        <AuthHeading title="Abre de nuevo el enlace de tu correo">
          Por seguridad, el enlace no se queda en la dirección del navegador. Ábrelo otra vez desde el correo para confirmar el cambio.
        </AuthHeading>
        {enter}
      </AuthLayout>
    )
  }
  return (
    <AuthLayout>
      <AuthHeading title="Confirma tu correo nuevo">
        Al confirmar, entrarás al gimnasio <strong className="font-semibold text-ink">{slug}</strong> con este correo y se cerrarán tus
        sesiones abiertas.
      </AuthHeading>
      <Form method="post" className="flex flex-col gap-4">
        <FormMessage message={result && 'fields' in result ? result.form : undefined} />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Confirmando" tone="button" /> : 'Confirmar correo'}
        </Button>
      </Form>
    </AuthLayout>
  )
}
