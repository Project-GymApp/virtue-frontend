import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { Message, ServiceDown, Unexpected } from '@/components/messages'
import { Button } from '@/components/ui/button'
import { Refusal } from '@/lib/problem'

const home = (
  <Button asChild>
    <Link to="/" className="text-white no-underline hover:text-white">
      Ir al inicio
    </Link>
  </Button>
)

/** A screen's `ErrorBoundary`: the refusal shown inside the shell. */
export function RouteError() {
  const error = useRouteError()
  if ((error instanceof Refusal || isRouteErrorResponse(error)) && error.status === 404) {
    return (
      <Message title="No encontramos esto" text="Puede que el enlace esté incompleto. Búscalo desde la lista.">
        {home}
      </Message>
    )
  }
  if (error instanceof Refusal) {
    // The entrance is over the screen; nothing to say here.
    if (error.type === 'reauth-needed') return null
    if (error.status === 503 || error.status === 502 || error.type === 'unreachable') return <ServiceDown home={home} />
    return <Unexpected reference={error.correlationId} home={home} />
  }
  return <Unexpected home={home} />
}

/** The same messages on a bare page: the session could not be restored, or no such address. */
export function BareError() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-page flex-col px-6 py-8">
      <Logo />
      <RouteError />
    </main>
  )
}
