import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { WarningCircleIcon } from '@phosphor-icons/react'
import { PageHeader, Unavailable } from '@/components/page'
import { needAttention } from './signups/api'
import { attention } from './signups/words'

export const loader = ({ request }: LoaderFunctionArgs) => needAttention(request.signal).catch(() => null)

/** `/`: what waits for someone at Virtue, without looking for it (015 US7). */
export function Component() {
  const waiting = useLoaderData<typeof loader>()
  return (
    <>
      <PageHeader title="Inicio" description="Lo que espera por alguien de Virtue." />
      {waiting === null ? (
        <Unavailable what="Registros" detail="No sabemos si alguno necesita atención. Intenta de nuevo en un momento." />
      ) : waiting === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-5 text-muted-ink">Nada pendiente. Todos los registros van bien.</p>
      ) : (
        <section aria-label="Registros" className="flex items-start gap-3 rounded-xl bg-warning p-5 text-warning-ink">
          <WarningCircleIcon aria-hidden="true" className="mt-0.5 size-6 flex-none" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-semibold">{attention(waiting)}</p>
            <p className="text-sm">Un gimnasio confirmó su correo y no se terminó de crear.</p>
            <Link to="/registros" className="mt-1 self-start font-medium text-warning-ink underline hover:text-ink">
              Ver y resolver
            </Link>
          </div>
        </section>
      )}
    </>
  )
}
