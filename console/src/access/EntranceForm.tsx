import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { FormMessage, PasswordField, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { api } from '../api'
import { start, type Entered } from '../session'
import { CodeField } from './CodeField'
import { CODE, CODE_SHAPE, entranceRefusal, typedCode } from './entrance'

interface Props {
  email?: string
  onEntered: (operatorId: string) => void
  /** Another way out, before the button. */
  children?: ReactNode
  recovery?: boolean
}

/** Email, password and code, all at once: no answer says which was wrong (015 FR-017). */
export function EntranceForm({ email, onEntered, children, recovery }: Props) {
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<FormRefusal>()

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = typedCode(form)
    if (!CODE.test(code)) return setRefusal({ fields: { code: CODE_SHAPE } })
    setBusy(true)
    setRefusal(undefined)
    try {
      const { data } = await api<Entered>('auth', '/session', {
        session: false,
        body: { email: String(form.get('email')).trim(), password: String(form.get('password')), code },
      })
      start(data)
      onEntered(data.operator.id)
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      setRefusal(entranceRefusal(error))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <TextField name="email" label="Correo" type="email" required autoComplete="username" defaultValue={email} />
      <PasswordField
        name="password"
        label="Contraseña"
        required
        maxLength={128}
        autoComplete="current-password"
        aside={
          recovery && (
            <Link to="/recuperar" className="text-sm">
              ¿La olvidaste?
            </Link>
          )
        }
      />
      <CodeField error={refusal?.fields.code} />
      <FormMessage message={refusal?.form} />
      <div className="flex flex-wrap justify-end gap-2">
        {children}
        <Button type="submit" disabled={busy} className={children ? undefined : 'w-full'}>
          {busy ? <Loader label="Entrando" tone="button" /> : 'Entrar'}
        </Button>
      </div>
    </form>
  )
}
