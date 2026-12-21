import { Form, Link, redirect, replace, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { FormMessage, PasswordField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { api } from '../api'
import { start, type Entered } from '../session'
import { CodeField } from './CodeField'
import { CODE, CODE_SHAPE, endOpenSession, messages, typedCode } from './entrance'
import { QrCode } from './QrCode'

// `/acceso?c=…`, where the invitation points: choose a password and link the phone, once. The link
// leaves the address on arrival and lives only in memory.

interface Enrolment {
  name: string
  email: string
  key: string
  uri: string
}

let link: string | null = null

export async function loader({ request }: LoaderFunctionArgs): Promise<{ enrolment: Enrolment } | { missing: 'link' | 'gone' }> {
  const url = new URL(request.url)
  const fromLink = url.searchParams.get('c')
  if (fromLink) {
    link = fromLink
    await endOpenSession()
    throw replace(url.pathname)
  }
  if (!link) return { missing: 'link' }
  try {
    return { enrolment: (await api<Enrolment>('auth', '/access/enrolment', { session: false, body: { link } })).data }
  } catch (error) {
    if (error instanceof Refusal && error.status === 410) return { missing: 'gone' }
    throw error
  }
}

/** A refused password or code keeps the same key on screen: asking for it again would only spend the limit. */
export const shouldRevalidate = ({ formMethod }: ShouldRevalidateFunctionArgs) => formMethod === undefined

export async function action({ request }: ActionFunctionArgs): Promise<{ gone: true } | FormRefusal> {
  const form = await request.formData()
  const code = typedCode(form)
  if (!link) return { gone: true }
  if (!CODE.test(code)) return { fields: { code: CODE_SHAPE } }
  let entered: Entered
  try {
    ;({ data: entered } = await api<Entered>('auth', '/access', { session: false, body: { link, password: String(form.get('password') ?? ''), code } }))
  } catch (error) {
    if (error instanceof Refusal && error.status === 410) return { gone: true }
    return refusedOr(error, messages)
  }
  link = null
  start(entered)
  throw redirect('/')
}

const APPS = 'Google Authenticator, Microsoft Authenticator, 1Password u otra que dé códigos de seis números'

export function Component() {
  const loaded = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const refusal = result && 'fields' in result ? result : undefined
  const title = <title>Configurar acceso · Consola de Virtue</title>

  if ('missing' in loaded || (result && 'gone' in result)) {
    const reloaded = 'missing' in loaded && loaded.missing === 'link'
    return (
      <AuthLayout>
        {title}
        {reloaded ? (
          <AuthHeading title="Abre de nuevo el enlace de tu correo">Por seguridad, el enlace no se queda en la dirección del navegador.</AuthHeading>
        ) : (
          <AuthHeading title="Este enlace ya no sirve">
            Puede que ya lo hayas usado, que haya pasado mucho tiempo o que te enviaran uno más nuevo. Pídele a otro operador que reinicie tu
            acceso y te llegará otro.
          </AuthHeading>
        )}
        <Link to="/entrar">Ir a entrar</Link>
      </AuthLayout>
    )
  }

  const { name, email, key, uri } = loaded.enrolment
  return (
    <AuthLayout>
      {title}
      <AuthHeading title={`Configura tu acceso, ${name}`}>
        Entrarás con <strong className="font-semibold text-ink">{email}</strong>, una contraseña y un código que cambia en tu teléfono.
      </AuthHeading>
      <Form method="post" className="flex flex-col gap-6">
        <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
        <PasswordField
          name="password"
          label="1. Crea tu contraseña"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          hint="12 caracteres o más. Una frase que recuerdes sirve."
          error={refusal?.fields.password}
        />
        <section aria-labelledby="telefono-titulo" className="flex flex-col gap-3">
          <h2 id="telefono-titulo" className="text-sm font-medium">
            2. Vincula tu teléfono
          </h2>
          <p className="text-sm text-muted-ink">Abre tu aplicación de códigos ({APPS}) y escanea esto:</p>
          <QrCode text={uri} label="Código QR para vincular tu teléfono" />
          <p className="text-sm text-muted-ink">
            ¿No puedes escanearlo? Escribe esta clave en la aplicación:
            <code className="figures mt-1 block break-all text-base font-semibold text-ink">{key.replace(/(.{4})(?=.)/g, '$1 ')}</code>
          </p>
        </section>
        <CodeField error={refusal?.fields.code} hint="3. Escribe los seis números que muestra ahora." />
        <FormMessage message={refusal?.form} />
        <Button type="submit" disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar y entrar'}
        </Button>
      </Form>
    </AuthLayout>
  )
}
