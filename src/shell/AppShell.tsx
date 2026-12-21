import { useEffect } from 'react'
import { Link, Outlet, useMatches, useNavigate } from 'react-router'
import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import { Frame } from '@/components/Frame'
import { Loader } from '@/components/page'
import { useCan } from '@/session/can'
import { ReauthDialog } from '@/session/ReauthDialog'
import { gymSlug, useSession } from '@/session/session'
import { useGym } from './gymContext'
import { Navigation } from './Navigation'
import { UpdateNotice } from './UpdateNotice'

/** The signed-in frame of a gym's staff. */
export function AppShell() {
  const session = useSession()
  const gym = useGym()
  const canDo = useCan()
  const navigate = useNavigate()
  const title = (useMatches().at(-1)?.handle as { title?: string } | undefined)?.title

  // Signed out here or in another tab: back to this gym's sign-in. Not when the set-password link
  // signed out: that page is already where the person is going.
  useEffect(() => {
    if (session.status !== 'signedOut' || session.stay) return
    const slug = gymSlug.get()
    void navigate(slug ? `/g/${slug}` : '/entrar', { replace: true })
  }, [session.status, session.stay, navigate])

  return (
    <>
      <Frame
        title={title ? `${title} · ${gym.name}` : gym.name}
        name={gym.name}
        navigation={<Navigation />}
        shortcut={
          canDo({ all: ['clients.read'] }) && (
            <Link to="/clientes" aria-label="Buscar cliente" className="flex size-control items-center justify-center text-white hover:text-white">
              <MagnifyingGlassIcon aria-hidden="true" className="size-5" />
            </Link>
          )
        }
        after={<UpdateNotice />}
      >
        <Outlet />
      </Frame>
      <ReauthDialog />
    </>
  )
}

/** The first load, while the session is restored and the gym's context read. */
export function FirstLoad() {
  return (
    <div className="grid min-h-dvh place-items-center text-muted-ink">
      <Loader label="Cargando" size={48} />
    </div>
  )
}
