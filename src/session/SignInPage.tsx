import { useEffect, useRef } from 'react'
import { Form, Link, redirect, useActionData, useNavigation, useParams, type ActionFunctionArgs } from 'react-router'
import { FormMessage, PasswordField, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { homeOf, redirectIfSignedIn, safeReturn } from './guards'
import { gymSlug, start, type Tokens } from './session'

export const loader = redirectIfSignedIn

/** Every refusal of the sign-in reads the same: no hint of which part was wrong. */
const REFUSED = 'El correo o la contraseña no coinciden.'

/** Asked only after the password matched, of a person who is both staff and client (013 R-905). */
type Result = FormRefusal | { choose: true }

export async function action({ request, params }: ActionFunctionArgs): Promise<Result> {
  const form = await request.formData()
  const slug = params.slug ?? ''
  const email = String(form.get('email') ?? '').trim()
  const profile = form.get('profile') ?? undefined
  let tokens: Tokens
  try {
    ;({ data: tokens } = await api<Tokens>('auth', '/auth/sign-in', {
      session: false,
      body: { tenantSlug: slug, email, password: String(form.get('password') ?? ''), ...(profile ? { profile } : {}) },
    }))
  } catch (error) {
    if (error instanceof Refusal && error.status === 401) return { fields: {}, form: REFUSED }
    if (error instanceof Refusal && error.status === 409 && error.type === 'profile-choice-required') return { choose: true }
    return refusedOr(error)
  }
  start(tokens, email)
  gymSlug.set(slug)
  const volver = new URL(request.url).searchParams.get('volver')
  throw redirect(homeOf() === '/mi' ? (volver?.startsWith('/mi') ? volver : '/mi') : safeReturn(volver))
}

/** `/g/:slug`: email and password for this gym. The code shown is the gym. */
export function Component() {
  const { slug = '' } = useParams()
  const result = useActionData<Result>()
  const refusal = result && 'fields' in result ? result : undefined
  const choose = result !== undefined && 'choose' in result
  const busy = useNavigation().state !== 'idle'
  const firstChoice = useRef<HTMLButtonElement>(null)

  // The choice appears after the password matched: focus moves to it, so a keyboard or a screen reader
  // lands on the question instead of the field above it.
  useEffect(() => {
    if (choose) firstChoice.current?.focus()
  }, [choose])

  return (
    <AuthLayout>
      <AuthHeading title="Inicia sesión">
        Gimnasio <strong className="font-semibold text-ink">{slug}</strong> · <Link to="/entrar">Cambiar</Link>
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
        {choose ? (
          <fieldset className="flex flex-col gap-2" aria-describedby="perfil-ayuda">
            <legend className="mb-1 font-semibold">¿Cómo quieres entrar?</legend>
            <p id="perfil-ayuda" className="mb-1 text-sm text-muted-ink">
              Eres parte del personal y también cliente de este gimnasio. Cada sesión es una de las dos; para cambiar, sal y vuelve a entrar.
            </p>
            <Button ref={firstChoice} type="submit" name="profile" value="STAFF" disabled={busy}>
              Entrar como personal
            </Button>
            <Button type="submit" name="profile" value="CLIENT" variant="outline" disabled={busy}>
              Entrar como cliente
            </Button>
          </fieldset>
        ) : (
          <Button type="submit" className="mt-1" disabled={busy}>
            {busy ? <Loader label="Entrando" tone="button" /> : 'Entrar'}
          </Button>
        )}
      </Form>
      <p className="text-sm text-muted-ink">¿Primera vez? Crea tu contraseña con el enlace del correo que te envió tu gimnasio.</p>
    </AuthLayout>
  )
}
