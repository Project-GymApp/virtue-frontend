import { Form, Link, redirect, useActionData, useNavigation, useParams, type ActionFunctionArgs } from 'react-router'
import { FormMessage, PasswordField, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { AuthHeading, AuthLayout } from './AuthLayout'
import { redirectIfSignedIn, safeReturn } from './guards'
import { gymSlug, start, type Tokens } from './session'

export const loader = redirectIfSignedIn

/** Every refusal of the sign-in reads the same: no hint of which part was wrong (US1-3). */
const REFUSED = 'El correo o la contraseña no coinciden.'

export async function action({ request, params }: ActionFunctionArgs): Promise<FormRefusal> {
  const form = await request.formData()
  const slug = params.slug ?? ''
  const email = String(form.get('email') ?? '').trim()
  let tokens: Tokens
  try {
    ;({ data: tokens } = await api<Tokens>('auth', '/auth/sign-in', {
      session: false,
      body: { tenantSlug: slug, email, password: String(form.get('password') ?? '') },
    }))
  } catch (error) {
    if (error instanceof Refusal && error.status === 401) return { fields: {}, form: REFUSED }
    return refusedOr(error)
  }
  start(tokens, email)
  gymSlug.set(slug)
  throw redirect(safeReturn(new URL(request.url).searchParams.get('volver')))
}

/** `/g/:slug`: email and password for this gym (T034, FR-001). The code shown is the gym (R-809). */
export function Component() {
  const { slug = '' } = useParams()
  const refusal = useActionData<FormRefusal>()
  const busy = useNavigation().state !== 'idle'

  return (
    <AuthLayout>
      <AuthHeading title="Inicia sesión">
        Gimnasio <strong className="font-semibold text-ink">{slug}</strong> · <Link to="/">Cambiar</Link>
      </AuthHeading>
      <Form method="post" className="flex flex-col gap-4">
        <TextField name="email" label="Correo" type="email" required autoComplete="username" />
        <PasswordField
          name="password"
          label="Contraseña"
          required
          autoComplete="current-password"
          aside={
            <Link to={`/g/${slug}/recuperar`} className="text-sm">
              ¿La olvidaste?
            </Link>
          }
        />
        <FormMessage message={refusal?.form} />
        <Button type="submit" className="mt-1" disabled={busy}>
          {busy ? <Loader label="Entrando" tone="button" /> : 'Entrar'}
        </Button>
      </Form>
      <p className="text-sm text-muted-ink">¿Primera vez? Crea tu contraseña con el enlace del correo que te envió tu gimnasio.</p>
    </AuthLayout>
  )
}
