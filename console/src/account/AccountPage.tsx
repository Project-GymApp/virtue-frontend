import { useEffect, useRef } from 'react'
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { FormMessage, PasswordField } from '@/components/fields'
import { Loader, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { outcome, refusalOf } from '@/lib/forms'
import { PASSWORD_LENGTH } from '../access/entrance'
import { api } from '../api'
import type { Operator } from '../session'
import { When } from '../values'

interface Me extends Operator {
  session: { startedAt: string; endsAt: string }
}

export const loader = async () => (await api<Me>('auth', '/me')).data

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  const secret = (name: string) => String(form.get(name) ?? '')
  return outcome(() => api('auth', '/me/password', { body: { currentPassword: secret('currentPassword'), newPassword: secret('newPassword') } }), {
    rules: {
      'invalid-credentials': ['currentPassword', 'La contraseña actual no coincide.'],
      'secret-out-of-bounds': ['newPassword', PASSWORD_LENGTH],
    },
  })
}

const card = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-6'

/** `/cuenta`: who is in, until when, and the own-password change. */
export function Component() {
  const me = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state === 'submitting'
  const form = useRef<HTMLFormElement>(null)
  const refusal = refusalOf(result)
  const changed = result && 'ok' in result

  useEffect(() => {
    if (result && 'ok' in result) form.current?.reset()
  }, [result])

  return (
    <>
      <PageHeader title="Tu cuenta" description="Solo tú ves esta página." />
      {changed && (
        <output className="block rounded-xl bg-tint px-5 py-4 text-tint-ink">
          <p className="font-semibold">Contraseña cambiada.</p>
          <p className="text-sm">Sigues dentro aquí. Cerramos tus otras sesiones y te enviamos un aviso al correo.</p>
        </output>
      )}
      <div className="grid max-w-3xl gap-6">
        <section className={card} aria-label="Tus datos">
          <div>
            <p className="font-semibold">{me.name}</p>
            <p className="text-muted-ink">{me.email}</p>
          </div>
          <p className="text-sm text-muted-ink">
            Entraste el <When value={me.session.startedAt} />. Esta sesión termina el <When value={me.session.endsAt} />, o antes si pasas 30
            minutos sin usar la consola.
          </p>
        </section>
        <section className={card} aria-labelledby="clave-titulo">
          <h2 id="clave-titulo" className="text-lg">
            Cambiar contraseña
          </h2>
          <Form ref={form} method="post" className="flex flex-col gap-4">
            <PasswordField name="currentPassword" label="Contraseña actual" required autoComplete="current-password" error={refusal?.fields.currentPassword} />
            <PasswordField
              name="newPassword"
              label="Contraseña nueva"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              hint="12 caracteres o más."
              error={refusal?.fields.newPassword}
            />
            <FormMessage message={refusal?.form} />
            <Button type="submit" className="self-start" disabled={busy}>
              {busy ? <Loader label="Cambiando" tone="button" /> : 'Cambiar contraseña'}
            </Button>
          </Form>
        </section>
      </div>
    </>
  )
}
