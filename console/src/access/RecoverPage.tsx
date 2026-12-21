import { Form, Link, useActionData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { FormMessage, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusedOr, text, type FormRefusal } from '@/lib/forms'
import { api } from '../api'
import { messages, redirectIfIn } from './entrance'

export const loader = redirectIfIn

export async function action({ request }: ActionFunctionArgs): Promise<{ sentTo: string } | FormRefusal> {
  const email = text(await request.formData(), 'email')
  try {
    await api('auth', '/recovery', { session: false, body: { email } })
    return { sentTo: email }
  } catch (error) {
    return refusedOr(error, messages)
  }
}

/** `/recuperar`: the same answer whoever the email belongs to. */
export function Component() {
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  return (
    <AuthLayout>
      <title>Recuperar contraseña · Consola de Virtue</title>
      {result && 'sentTo' in result ? (
        <>
          <AuthHeading title="Revisa tu correo">
            Si {result.sentTo} es de alguien que opera Virtue, en unos minutos le llega un enlace. Sirve una sola vez.
          </AuthHeading>
          <p className="text-sm text-muted-ink">¿No llega? Mira en correo no deseado o pide otro en unos minutos. Otro operador también puede reiniciar tu acceso.</p>
        </>
      ) : (
        <>
          <AuthHeading title="¿Olvidaste tu contraseña?">
            Te enviaremos un enlace para crear una nueva. Para entrar seguirás necesitando el código de tu teléfono.
          </AuthHeading>
          <Form method="post" className="flex flex-col gap-4">
            <TextField name="email" label="Correo" type="email" required autoComplete="username" error={result?.fields.email} />
            <FormMessage message={result?.form} />
            <Button type="submit" disabled={busy}>
              {busy ? <Loader label="Enviando" tone="button" /> : 'Enviar enlace'}
            </Button>
          </Form>
        </>
      )}
      <Link to="/entrar">Volver a entrar</Link>
    </AuthLayout>
  )
}
