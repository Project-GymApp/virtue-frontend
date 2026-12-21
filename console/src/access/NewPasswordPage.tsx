import { Form, Link, replace, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { FormMessage, PasswordField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { api } from '../api'
import { endOpenSession, messages } from './entrance'

// `/recuperar/nueva?c=…`, where the recovery email points. The link leaves the address on arrival and
// lives only in memory, so neither history nor a Referer keeps it.

let link: string | null = null

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const fromLink = url.searchParams.get('c')
  if (!fromLink) return { opened: link !== null }
  link = fromLink
  await endOpenSession()
  throw replace(url.pathname)
}

export async function action({ request }: ActionFunctionArgs): Promise<{ done: true } | { gone: true } | FormRefusal> {
  if (!link) return { gone: true }
  try {
    await api('auth', '/recovery/redeem', { session: false, body: { link, password: String((await request.formData()).get('password') ?? '') } })
  } catch (error) {
    if (!(error instanceof Refusal && error.status === 410)) return refusedOr(error, messages)
    link = null
    return { gone: true }
  }
  link = null
  return { done: true }
}

export function Component() {
  const { opened } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const refusal = result && 'fields' in result ? result : undefined

  const body = () => {
    if (result && 'done' in result) {
      return (
        <>
          <AuthHeading title="Contraseña cambiada">Cerramos las sesiones que tenías abiertas. Entra con la nueva y el código de tu teléfono.</AuthHeading>
          <Button asChild>
            <Link to="/entrar" className="text-white no-underline hover:text-white">
              Entrar
            </Link>
          </Button>
        </>
      )
    }
    if (result && 'gone' in result) {
      return (
        <>
          <AuthHeading title="Este enlace ya no sirve">Puede que ya lo hayas usado, que haya pasado mucho tiempo o que pidieras otro después.</AuthHeading>
          <Link to="/recuperar">Pedir otro enlace</Link>
        </>
      )
    }
    if (!opened) {
      return (
        <>
          <AuthHeading title="Abre de nuevo el enlace de tu correo">Por seguridad, el enlace no se queda en la dirección del navegador.</AuthHeading>
          <Link to="/entrar">Ir a entrar</Link>
        </>
      )
    }
    return (
      <>
        <AuthHeading title="Crea tu contraseña nueva">Al guardarla se cierran las sesiones que tengas abiertas.</AuthHeading>
        <Form method="post" className="flex flex-col gap-4">
          <PasswordField
            name="password"
            label="Contraseña nueva"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            hint="12 caracteres o más. Una frase que recuerdes sirve."
            error={refusal?.fields.password}
          />
          <FormMessage message={refusal?.form} />
          <Button type="submit" disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar contraseña'}
          </Button>
        </Form>
      </>
    )
  }

  return (
    <AuthLayout>
      <title>Contraseña nueva · Consola de Virtue</title>
      {body()}
    </AuthLayout>
  )
}
