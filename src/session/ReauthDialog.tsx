import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Dialog } from '@/components/Dialog'
import { FieldError, Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useGym } from '@/shell/gymContext'
import { decodeClaims, getSession, signOut, start, useSession, type Tokens } from './session'

/**
 * Opens over the current screen when the session could not be renewed (US1-5, research R-804). The
 * same person signing in closes it and the waiting calls repeat, so an open form keeps what was typed;
 * another person starts at home with nothing of the previous screen; "Salir" signs out.
 */
export function ReauthDialog() {
  const session = useSession()
  const gym = useGym()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const previousStaff = getSession().claims?.staff
    setBusy(true)
    setError(undefined)
    try {
      const { data } = await api<Tokens>('auth', '/auth/sign-in', {
        session: false,
        body: { tenantSlug: gym.slug, email, password: String(form.get('password')) },
      })
      const sameStaff = decodeClaims(data.accessToken).staff === previousStaff
      start(data, email)
      if (!sameStaff) void navigate('/inicio', { replace: true })
    } catch (refusal) {
      if (!(refusal instanceof Refusal)) throw refusal
      setError(refusal.status === 401 ? 'El correo o la contraseña no coinciden.' : formRefusal(refusal).form)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={session.status === 'reauthenticating'} title="Vuelve a entrar">
      <p className="text-muted-ink">Tu sesión terminó. Entra de nuevo para seguir; lo que estabas haciendo sigue aquí.</p>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Correo</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            defaultValue={session.email}
            className="h-control rounded-md border border-line-strong bg-surface px-3"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Contraseña</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'reauth-error' : undefined}
            className="h-control rounded-md border border-line-strong bg-surface px-3"
          />
        </label>
        <FieldError id="reauth-error" message={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => void signOut()} disabled={busy}>
            Salir
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? <Loader label="Entrando" tone="button" /> : 'Entrar'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
