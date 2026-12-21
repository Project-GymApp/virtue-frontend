import { useState, type FormEvent } from 'react'
import { FormMessage, TextField } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { dateTime } from '@/lib/format'
import { formRefusal, text } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { call, nextTry } from './api'
import { forgetSent, keepSent, type Sent } from './sent'

const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** After the form: where the message went, and how to correct the address or ask for it again (FR-011). */
export function SentPage({ sent, onSent, onClosed }: { sent: Sent; onSent: (sent: Sent) => void; onClosed: () => void }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [refusal, setRefusal] = useState<{ email?: string; form?: string }>()
  const [closed, setClosed] = useState(false)

  async function ask(email?: string) {
    setBusy(true)
    setDone('')
    setRefusal(undefined)
    try {
      await call('/signups/correction', { body: { correction: sent.correction, email } })
      const now = { ...sent, email: email ?? sent.email }
      keepSent(now)
      onSent(now)
      setDone(`Enviamos un enlace nuevo a ${now.email}. El anterior ya no sirve.`)
      return true
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      if (error.status === 410) {
        forgetSent()
        setClosed(true)
      } else if (error.status === 429) setRefusal({ form: `Ya se pidieron varios mensajes. Puedes pedir otro ${nextTry(error)}.` })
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
    const email = text(new FormData(form), 'email').toLowerCase()
    if (!email) return setRefusal({ email: 'Escribe el correo.' })
    if (await ask(email)) form.reset()
  }

  if (closed) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-3xl">Este registro ya no espera confirmación</h1>
        <p className="text-muted-ink">Puede que ya lo hayas confirmado desde tu correo o que hayan pasado las 24 horas. Si no lo confirmaste, regístralo otra vez.</p>
        <Button onClick={onClosed}>Registrar un gimnasio</Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl">Mira tu correo</h1>
        <p>
          Enviamos un enlace a <strong className="font-semibold wrap-anywhere">{sent.email}</strong> para confirmar el registro de{' '}
          <strong className="font-semibold wrap-anywhere">{sent.gymName}</strong>.
        </p>
        <p className="text-muted-ink">
          Sirve por 24 horas, hasta el {dateTime(sent.expiresAt, here())}. Todavía no hemos creado nada: tu gimnasio se crea cuando confirmes.
        </p>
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
