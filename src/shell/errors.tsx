import { isRouteErrorResponse, Link, useMatches, useRouteError } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { Message, ServiceDown, Unexpected } from '@/components/messages'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Refusal } from '@/lib/problem'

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

export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <PageNotFound />
  if (error instanceof Refusal) {
    if (error.type === 'reauth-needed') return null
    if (error.status === 403) return <NoAccess />
    if (error.status === 404) return <NotFound />
    if (error.status === 503 || error.type === 'unreachable') return <ServiceDown home={home} />
    return <Unexpected reference={error.correlationId} home={home} />
  }
  return <Unexpected home={home} />
}

export function ShellError() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-page flex-col px-6 py-8">
      <Logo />
      <RouteError />
    </main>
  )
}

export function Pending() {
  const matches = useMatches()
  const title = (matches.at(-1)?.handle as { title?: string } | undefined)?.title ?? ''
  return <PageHeader title={title} description="Esta pantalla llega en una próxima entrega." />
}
