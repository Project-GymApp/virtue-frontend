import { useState } from 'react'
import { MailSent } from '@/components/MailSent'
import { Button } from '@/components/ui/button'
import { dateTime } from '@/lib/format'
import { call } from './api'
import { forgetSent, keepSent, type Sent } from './sent'

const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function SentPage({ sent, onSent, onClosed }: { sent: Sent; onSent: (sent: Sent) => void; onClosed: () => void }) {
  const [closed, setClosed] = useState(false)

  async function ask(email?: string) {
    await call('/signups/correction', { body: { correction: sent.correction, email } })
    const now = { ...sent, email: email ?? sent.email }
    keepSent(now)
    onSent(now)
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
    <MailSent
      title="Mira tu correo"
      email={sent.email}
      onAsk={ask}
      onClosed={() => {
        forgetSent()
        setClosed(true)
      }}
    >
      <p>
        Enviamos un enlace a <strong className="font-semibold wrap-anywhere">{sent.email}</strong> para confirmar el registro de{' '}
        <strong className="font-semibold wrap-anywhere">{sent.gymName}</strong>.
      </p>
      <p className="text-muted-ink">
        Sirve por 24 horas, hasta el {dateTime(sent.expiresAt, here())}. Todavía no hemos creado nada: tu gimnasio se crea cuando confirmes.
      </p>
    </MailSent>
  )
}
