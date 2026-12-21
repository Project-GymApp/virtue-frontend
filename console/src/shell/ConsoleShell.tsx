import { useEffect } from 'react'
import { Outlet, useLocation, useMatches, useNavigate } from 'react-router'
import { BuildingsIcon, HouseIcon, SignOutIcon, TagIcon, UserCircleIcon, UserPlusIcon, UsersThreeIcon } from '@phosphor-icons/react'
import { Logo } from '@/components/brand/Logo'
import { Frame, NavigationLink } from '@/components/Frame'
import { signOut, useSession } from '../session'
import { ReentryDialog } from './ReentryDialog'

const ENTRIES = [
  { to: '/', label: 'Inicio', icon: HouseIcon },
  { to: '/gimnasios', label: 'Gimnasios', icon: BuildingsIcon },
  { to: '/planes', label: 'Planes', icon: TagIcon },
  { to: '/registros', label: 'Registros', icon: UserPlusIcon },
  { to: '/operadores', label: 'Operadores', icon: UsersThreeIcon },
] as const

function Navigation() {
  const { operator } = useSession()
  const { pathname } = useLocation()
  const within = (to: string) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`))
  return (
    <div className="flex h-full flex-col gap-5 px-3 pt-4.5 pb-3.5">
      <div className="px-2">
        <Logo size={24} tone="pine" />
        <p className="mt-1 text-xs text-on-pine-muted">Consola</p>
      </div>
      <nav aria-label="Principal" className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
        {ENTRIES.map((entry) => (
          <NavigationLink key={entry.to} {...entry} active={within(entry.to)} />
        ))}
      </nav>
      <div className="flex flex-col gap-0.5">
        <NavigationLink to="/cuenta" label={operator?.name ?? 'Tu cuenta'} icon={UserCircleIcon} active={within('/cuenta')} />
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex h-control cursor-pointer items-center gap-3 rounded-md px-3 text-[0.906rem] font-medium text-on-pine hover:bg-pine-hover-surface hover:text-white"
        >
          <SignOutIcon aria-hidden="true" className="size-5 flex-none" />
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

export function ConsoleShell() {
  const { status } = useSession()
  const navigate = useNavigate()
  const title = (useMatches().at(-1)?.handle as { title?: string } | undefined)?.title

  useEffect(() => {
    if (status === 'out') void navigate('/entrar', { replace: true })
  }, [status, navigate])

  return (
    <>
      <Frame title={title ? `${title} · Consola de Virtue` : 'Consola de Virtue'} name="Consola de Virtue" navigation={<Navigation />}>
        <Outlet />
      </Frame>
      <ReentryDialog />
    </>
  )
}
