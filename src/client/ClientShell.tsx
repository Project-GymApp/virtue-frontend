import { useEffect } from 'react'
import { NavLink, Outlet, useLoaderData, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { signOut, useSession } from '@/session/session'

/** Organization's `GET /api/v1/tenant/context`, which a client session may read (013). */
export interface ClientGym {
  slug: string
  name: string
  currency: string
  timezone: string
}

export async function loader(): Promise<ClientGym> {
  return (await api<ClientGym>('organization', '/tenant/context')).data
}

/** The client's frame: the gym's name always in view (FR-025), and sign-out. */
export function Component() {
  const gym = useLoaderData<typeof loader>()
  const session = useSession()
  const navigate = useNavigate()

  useEffect(() => {
    if (session.status === 'signedOut' && !session.stay) void navigate(`/g/${gym.slug}`, { replace: true })
  }, [session.status, session.stay, gym.slug, navigate])

  return (
    <div className="flex min-h-dvh flex-col">
      <title>{gym.name}</title>
      <header className="on-pine flex items-center gap-3 bg-pine px-4 py-3 text-white">
        <span className="flex-1 truncate font-semibold">{gym.name}</span>
        <Button variant="ghost" className="text-white hover:bg-pine-hover-surface" onClick={() => void signOut()}>
          Salir
        </Button>
      </header>
      <nav aria-label="Tu cuenta" className="flex gap-1 border-b border-line bg-surface px-4">
        {[
          ['/mi', 'Inicio'],
          ['/mi/horario', 'Clases'],
          ['/mi/reservas', 'Reservas'],
          ['/mi/historial', 'Historial'],
          ['/mi/perfil', 'Perfil'],
        ].map(([to, label]) => (
          <NavLink key={to} to={to} end className="border-b-2 border-transparent px-3 py-2 aria-[current=page]:border-pine aria-[current=page]:font-semibold">
            {label}
          </NavLink>
        ))}
      </nav>
      <main id="contenido" className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
