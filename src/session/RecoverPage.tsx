import { Form, Link, useActionData, useNavigation, useParams, type ActionFunctionArgs } from 'react-router'
import { FormMessage, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { RecoverySent } from './RecoverySent'
import { redirectIfSignedIn } from './guards'
import { requestRecovery, type RecoveryResult } from './recovery'

export const loader = redirectIfSignedIn

export async function action({ request, params }: ActionFunctionArgs) {
  const email = String((await request.formData()).get('email') ?? '').trim()
  return requestRecovery(params.slug ?? '', email)
}

/** `/g/:slug/recuperar`. */
export function Component() {
  const { slug = '' } = useParams()
  const result = useActionData<RecoveryResult>()
  const busy = useNavigation().state !== 'idle'

  return (
    <AuthLayout>
      {result && 'sentTo' in result ? (
        <RecoverySent email={result.sentTo} slug={slug} />
      ) : (
        <>
          <AuthHeading title="¿Olvidaste tu contraseña?">
            Escribe el correo con el que entras a <strong className="font-semibold text-ink">{slug}</strong>. Te enviaremos un enlace para
            crear una nueva.
          </AuthHeading>
          <Form method="post" className="flex flex-col gap-4">
            <TextField name="email" label="Correo" type="email" required autoComplete="username" />
            <FormMessage message={result?.form} />
            <Button type="submit" disabled={busy}>
              {busy ? <Loader label="Enviando" tone="button" /> : 'Enviar enlace'}
            </Button>
          </Form>
          <Link to={`/g/${slug}`}>Volver a entrar</Link>
        </>
      )}
    </AuthLayout>
  )
}
