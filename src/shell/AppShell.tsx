import { useEffect, useRef } from 'react'
import { Link, Outlet, useMatches, useNavigate } from 'react-router'
import { ListIcon, MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { useCan } from '@/session/can'
import { ReauthDialog } from '@/session/ReauthDialog'
import { gymSlug, useSession } from '@/session/session'
import { useGym } from './gymContext'
import { Navigation } from './Navigation'
import { UpdateNotice } from './UpdateNotice'

/** The signed-in frame (FR-081, FR-084): the pine side bar, or under 768 px a top bar and a menu. */
export function AppShell() {
  const session = useSession()
  const gym = useGym()
  const canDo = useCan()
  const navigate = useNavigate()
  const menu = useRef<HTMLDialogElement>(null)
  const title = (useMatches().at(-1)?.handle as { title?: string } | undefined)?.title

  // Signed out here or in another tab: back to this gym's sign-in. Not when the set-password link
  // signed out: that page is already where the person is going.
  useEffect(() => {
    if (session.status !== 'signedOut' || session.stay) return
    const slug = gymSlug.get()
    void navigate(slug ? `/g/${slug}` : '/', { replace: true })
  }, [session.status, session.stay, navigate])

  const closeMenu = () => menu.current?.close()

  return (
    <div className="flex min-h-dvh">
      <title>{title ? `${title} · ${gym.name}` : gym.name}</title>
      <a
        href="#contenido"
        className="sr-only z-10 rounded-md print:hidden bg-surface px-4 py-3 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>

      <aside className="on-pine sticky top-0 hidden h-dvh print:hidden w-sidebar flex-none bg-pine text-white md:block">
        <Navigation />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="on-pine flex items-center gap-2.5 bg-pine px-3 py-2.5 text-white md:hidden print:hidden">
          <Button variant="ghost" size="icon" aria-label="Abrir menú" className="text-white hover:bg-pine-hover-surface" onClick={() => menu.current?.showModal()}>
            <ListIcon aria-hidden="true" className="size-6" />
          </Button>
          <span className="flex-1 truncate font-semibold">{gym.name}</span>
          {canDo({ all: ['clients.read'] }) && (
            <Link to="/clientes" aria-label="Buscar cliente" className="flex size-control items-center justify-center text-white hover:text-white">
              <MagnifyingGlassIcon aria-hidden="true" className="size-5" />
            </Link>
          )}
        </header>

        <main id="contenido" className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-6 md:px-10 md:py-8 print:p-0">
          <Outlet />
        </main>
        <UpdateNotice />
      </div>

      <dialog
        ref={menu}
        aria-label="Menú"
        className="on-pine m-0 h-dvh max-h-dvh w-[min(85vw,var(--spacing-sidebar))] bg-pine p-0 text-white"
      >
        <Button variant="ghost" size="icon" aria-label="Cerrar menú" className="absolute top-3 right-2 text-white hover:bg-pine-hover-surface" onClick={closeMenu}>
          <XIcon aria-hidden="true" />
        </Button>
        <Navigation onNavigate={closeMenu} />
      </dialog>

      <ReauthDialog />
    </div>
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
