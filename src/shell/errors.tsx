import { useState, type ReactNode } from 'react'
import { isRouteErrorResponse, Link, useMatches, useRevalidator, useRouteError } from 'react-router'
import { CheckIcon, CopyIcon } from '@phosphor-icons/react'
import { Logo, Mark } from '@/components/brand/Logo'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Refusal } from '@/lib/problem'

// The screens a refusal becomes (contracts/service-usage.md, "Refusals → screen"), worded as on the
// owner's canvas.

function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="flex max-w-xl flex-col items-start gap-3.5 py-16">
      <Mark size={40} />
      <h1 className="text-3xl">{title}</h1>
      <p className="text-muted-ink">{text}</p>
      <div className="mt-1.5 flex flex-wrap gap-2.5">{children}</div>
    </section>
  )
}

const home = (
  <Button asChild>
    <Link to="/inicio" className="text-white no-underline hover:text-white">
      Ir al inicio
    </Link>
  </Button>
)

export function NoAccess() {
  return (
    <Message
      title="No tienes permiso para ver esto"
      text="Tu rol no incluye esta parte de Virtue. Si la necesitas para tu trabajo, pídele a quien administra el gimnasio que te la dé."
    >
      {home}
    </Message>
  )
}

export function NotFound() {
  return (
    <Message
      title="No encontramos este registro"
      text="Puede que el enlace esté incompleto o que no sea de este gimnasio. Búscalo desde la lista."
    >
      {home}
    </Message>
  )
}

/** Any address outside the route table; shown with or without a session. */
export function PageNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-page flex-col px-6 py-8">
      <Logo />
      <Message title="Esta página no existe" text="Revisa la dirección o vuelve al inicio.">
        {home}
      </Message>
    </main>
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

function ServiceDown() {
  // The device itself is offline: say that, not that a service is down (FR-086).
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

function Unexpected({ reference }: { reference?: string }) {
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

/** A screen's `ErrorBoundary`: the refusal shown inside the shell. */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <PageNotFound />
  if (error instanceof Refusal) {
    // The re-authentication dialog is over the screen; nothing to say here.
    if (error.type === 'reauth-needed') return null
    if (error.status === 403) return <NoAccess />
    if (error.status === 404) return <NotFound />
    if (error.status === 503 || error.type === 'unreachable') return <ServiceDown />
    return <Unexpected reference={error.correlationId} />
  }
  return <Unexpected />
}

/** The shell itself could not load (no gym context): the same messages on a bare page. */
export function ShellError() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-page flex-col px-6 py-8">
      <Logo />
      <RouteError />
    </main>
  )
}

/** Routes whose screen comes with a later story: its title, so navigation can be walked. */
export function Pending() {
  const matches = useMatches()
  const title = (matches.at(-1)?.handle as { title?: string } | undefined)?.title ?? ''
  return <PageHeader title={title} description="Esta pantalla llega en una próxima entrega." />
}
