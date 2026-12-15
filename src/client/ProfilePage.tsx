import { useEffect, useRef, type ReactNode } from 'react'
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { FormMessage, PasswordField } from '@/components/fields'
import { Loader, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { start, type Tokens } from '@/session/session'
import { myProfile } from './api'

// `/mi/perfil`: the client's record as the gym holds it (013 FR-020), and their own password change (US4).

export async function loader() {
  return myProfile()
}

type Result = { changed: true } | FormRefusal

/** Auth's own-password change, as staff do it: a fresh pair here, every other device signed out. */
export async function action({ request }: ActionFunctionArgs): Promise<Result> {
  const form = await request.formData()
  // Auth wants the address of the signed-in person: the one the gym holds.
  const email = String(form.get('email') ?? '')
  try {
    const { data } = await api<Tokens>('auth', '/auth/secret/change', {
      renew: false,
      body: { currentSecret: String(form.get('currentSecret') ?? ''), newSecret: String(form.get('newSecret') ?? ''), email },
    })
    start(data, email)
    return { changed: true }
  } catch (error) {
    if (error instanceof Refusal && error.status === 401) return { fields: { currentSecret: 'La contraseña actual no coincide.' } }
    if (error instanceof Refusal && error.status === 422) return { fields: { newSecret: 'Usa entre 12 y 128 caracteres.' } }
    return refusedOr(error)
  }
}

const card = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5'

export function Component() {
  const profile = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const busy = useNavigation().state === 'submitting'
  const form = useRef<HTMLFormElement>(null)
  const refusal = result && 'fields' in result ? result : undefined

  useEffect(() => {
    if (result && 'changed' in result) form.current?.reset()
  }, [result])

  const rows: [string, ReactNode][] = [
    ['Documento', `${profile.documentType} ${profile.documentNumber}`],
    ['Correo', profile.email],
    ['Teléfono', profile.phone],
    ...profile.fields.map((f): [string, ReactNode] => [f.label, f.value]),
  ]
  return (
    <>
      <PageHeader title={`${profile.firstName} ${profile.lastName}`} description="Tus datos como los tiene el gimnasio." />
      <dl className={`${card} grid sm:grid-cols-2`}>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-ink">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
      </dl>

      {result && 'changed' in result && (
        <output className="block rounded-xl bg-tint px-5 py-4 text-tint-ink">
          <p className="font-semibold">Contraseña cambiada.</p>
          <p className="text-sm">Sigues dentro en este equipo. En los demás se cerrará la sesión.</p>
        </output>
      )}
      {profile.email && (
        <section className={card} aria-labelledby="clave-titulo">
          <div>
            <h2 id="clave-titulo" className="text-lg">
              Cambiar contraseña
            </h2>
            <p className="text-sm text-muted-ink">Se cerrará tu sesión en los otros equipos.</p>
          </div>
          <Form ref={form} method="post" className="flex flex-col gap-4">
            <input type="hidden" name="email" value={profile.email} />
            <PasswordField name="currentSecret" label="Contraseña actual" required autoComplete="current-password" error={refusal?.fields.currentSecret} />
            <PasswordField
              name="newSecret"
              label="Contraseña nueva"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              hint="12 caracteres o más."
              error={refusal?.fields.newSecret}
            />
            <FormMessage message={refusal?.form} />
            <Button type="submit" className="self-start" disabled={busy}>
              {busy ? <Loader label="Cambiando" tone="button" /> : 'Cambiar contraseña'}
            </Button>
          </Form>
        </section>
      )}
    </>
  )
}
