import { useState, type ReactNode } from 'react'
import { useRevalidator } from 'react-router'
import { CheckIcon, CopyIcon } from '@phosphor-icons/react'
import { Mark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'

// What takes the place of a screen that could not be shown, worded as the owner approved it.

export function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="flex max-w-xl flex-col items-start gap-3.5 py-16">
      <Mark size={40} />
      <h1 className="text-3xl">{title}</h1>
      <p className="text-muted-ink">{text}</p>
      <div className="mt-1.5 flex flex-wrap gap-2.5">{children}</div>
    </section>
  )
}

function Retry() {
  const revalidator = useRevalidator()
  return (
    <Button variant="outline" onClick={() => void revalidator.revalidate()} disabled={revalidator.state === 'loading'}>
      Intentar de nuevo
    </Button>
  )
}

/** `home` is the way back to this application's start. */
export function ServiceDown({ home }: { home: ReactNode }) {
  // The device itself is offline: say that, not that a service is down.
  if (!navigator.onLine) {
    return (
      <Message title="No hay conexión a internet" text="Revisa la conexión del equipo. Nada se vende ni se guarda sin conexión.">
        <Retry />
      </Message>
    )
  }
  return (
    <Message title="Ese servicio no responde ahora" text="No es algo que hayas hecho. Intenta de nuevo en un momento.">
      <Retry />
      {home}
    </Message>
  )
}

export function Unexpected({ reference, home }: { reference?: string; home: ReactNode }) {
  const [copied, setCopied] = useState(false)
  return (
    <Message
      title="Algo salió mal de nuestro lado"
      text="No es algo que hayas hecho. Intenta de nuevo; si vuelve a pasar, comparte esta referencia con soporte de Virtue para que lo encontremos rápido."
    >
      {reference && (
        <div className="flex w-full items-center gap-3 rounded-md border border-line bg-surface px-4 py-2">
          <span className="text-sm text-muted-ink">Referencia</span>
          <code className="figures flex-1 font-semibold">{reference}</code>
          <Button
            variant="ghost"
            size="icon"
            aria-label={copied ? 'Referencia copiada' : 'Copiar referencia'}
            onClick={() => void navigator.clipboard.writeText(reference).then(() => setCopied(true))}
          >
            {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          </Button>
        </div>
      )}
      <Retry />
      {home}
    </Message>
  )
}
