import { useState, type FormEvent, type ReactNode } from 'react'
import { FormMessage, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { formRefusal, text } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { nextTry } from '@/lib/publicCall'

interface Props {
  title: string
  children: ReactNode
  email: string
  onAsk: (email?: string) => Promise<unknown>
  onClosed: () => void
}

export function MailSent({ title, children, email, onAsk, onClosed }: Props) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [refusal, setRefusal] = useState<{ email?: string; form?: string }>()

  async function ask(corrected?: string) {
    setBusy(true)
    setDone('')
    setRefusal(undefined)
    try {
      await onAsk(corrected)
      setDone(`Enviamos un enlace nuevo a ${corrected ?? email}. El anterior ya no sirve.`)
      return true
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      if (error.status === 410) onClosed()
      else if (error.status === 429) setRefusal({ form: `Ya se pidieron varios mensajes. Puedes pedir otro ${nextTry(error)}.` })
      else if (error.type === 'no-answer') setRefusal({ form: 'No recibimos respuesta. Mira tu correo antes de repetir: puede que el mensaje ya esté en camino.' })
      else if (error.status === 400) setRefusal({ email: 'Escribe un correo válido, como marta@ejemplo.com.' })
      else setRefusal({ form: formRefusal(error).form })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const corrected = text(new FormData(form), 'email').toLowerCase()
    if (!corrected) return setRefusal({ email: 'Escribe el correo.' })
    if (await ask(corrected)) form.reset()
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl">{title}</h1>
        {children}
      </div>

      <output className="block empty:hidden rounded-xl bg-tint px-5 py-4 font-medium text-tint-ink">{done}</output>
      <FormMessage message={refusal?.form} />

      <section aria-labelledby="no-llega" className="flex flex-col items-start gap-3">
        <h2 id="no-llega" className="text-lg">
          ¿No te llega?
        </h2>
        <p className="text-muted-ink">Revisa la carpeta de correo no deseado. Si no está, te lo enviamos otra vez.</p>
        <Button variant="outline" disabled={busy} onClick={() => void ask()}>
          {busy ? <Loader label="Enviando" /> : 'Enviar otra vez'}
        </Button>
      </section>

      <section aria-labelledby="correo-mal" className="flex flex-col gap-3">
        <h2 id="correo-mal" className="text-lg">
          ¿Escribiste mal el correo?
        </h2>
        <form onSubmit={(event) => void correct(event)} noValidate className="flex flex-col items-start gap-3">
          <div className="w-full">
            <TextField name="email" label="Correo correcto" type="email" autoComplete="email" maxLength={254} error={refusal?.email} />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            Enviar a este correo
          </Button>
        </form>
      </section>
    </div>
  )
}
