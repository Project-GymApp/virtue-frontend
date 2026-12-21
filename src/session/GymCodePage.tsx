import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { FieldError } from '@/components/page'
import { Button } from '@/components/ui/button'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { redirectIfSignedIn } from './guards'
import { gymSlug } from './session'

export const loader = redirectIfSignedIn

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** `/entrar`: the gym's short code, then its sign-in page. */
export function Component() {
  const navigate = useNavigate()
  const [error, setError] = useState<string>()

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const slug = String(new FormData(event.currentTarget).get('codigo')).trim().toLowerCase()
    if (!SLUG.test(slug)) {
      setError('El código lleva solo letras, números y guiones.')
      return
    }
    void navigate(`/g/${slug}`)
  }

  return (
    <AuthLayout>
      <AuthHeading title="¿A qué gimnasio entras?">Escribe el código de tu gimnasio. Viene en el correo de bienvenida.</AuthHeading>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="codigo" className="text-sm font-medium">
            Código del gimnasio
          </label>
          <div className="flex h-control items-center rounded-md border border-line-strong bg-surface pl-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pine">
            <span aria-hidden="true" className="text-muted-ink">
              virtue.app/g/
            </span>
            <input
              id="codigo"
              name="codigo"
              required
              autoComplete="organization"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={gymSlug.get() ?? ''}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'codigo-error' : undefined}
              className="h-full min-w-0 flex-1 bg-transparent pr-3 outline-none"
            />
          </div>
          <FieldError id="codigo-error" message={error} />
        </div>
        <Button type="submit">Continuar</Button>
      </form>
      <p className="text-sm text-muted-ink">¿No lo tienes? Pídeselo al administrador de tu gimnasio.</p>
    </AuthLayout>
  )
}
