import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { Icon } from '@phosphor-icons/react'
import { ListIcon, XIcon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface FrameProps {
  /** The window's title. */
  title: string
  /** In the top bar under 768 px. */
  name: string
  /** The side bar's content. */
  navigation: ReactNode
  /** In the top bar under 768 px, on its right. */
  shortcut?: ReactNode
  /** Over or after the screen: notices. */
  after?: ReactNode
  children: ReactNode
}

/** The signed-in frame: the pine side bar, or under 768 px a top bar and a menu. */
export function Frame({ title, name, navigation, shortcut, after, children }: FrameProps) {
  const menu = useRef<HTMLDialogElement>(null)
  const { key } = useLocation()
  // Going anywhere closes the menu it was chosen from.
  useEffect(() => {
    if (key) menu.current?.close()
  }, [key])

  return (
    <div className="flex min-h-dvh">
      <title>{title}</title>
      <a
        href="#contenido"
        className="sr-only z-10 rounded-md print:hidden bg-surface px-4 py-3 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>

      <aside className="on-pine sticky top-0 hidden h-dvh print:hidden w-sidebar flex-none bg-pine text-white md:block">{navigation}</aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="on-pine flex items-center gap-2.5 bg-pine px-3 py-2.5 text-white md:hidden print:hidden">
          <Button variant="ghost" size="icon" aria-label="Abrir menú" className="text-white hover:bg-pine-hover-surface" onClick={() => menu.current?.showModal()}>
            <ListIcon aria-hidden="true" className="size-6" />
          </Button>
          <span className="flex-1 truncate font-semibold">{name}</span>
          {shortcut}
        </header>

        <main id="contenido" className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-6 md:px-10 md:py-8 print:p-0">
          {children}
        </main>
        {after}
      </div>

      <dialog
        ref={menu}
        aria-label="Menú"
        className="on-pine m-0 h-dvh max-h-dvh w-[min(85vw,var(--spacing-sidebar))] bg-pine p-0 text-white"
      >
        <Button variant="ghost" size="icon" aria-label="Cerrar menú" className="absolute top-3 right-2 text-white hover:bg-pine-hover-surface" onClick={() => menu.current?.close()}>
          <XIcon aria-hidden="true" />
        </Button>
        {navigation}
      </dialog>
    </div>
  )
}

/** One entry of the side bar. */
export function NavigationLink({ to, label, icon: Icon, active }: { to: string; label: string; icon: Icon; active: boolean }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-control items-center gap-3 rounded-md px-3 text-[0.906rem] font-medium no-underline transition-colors duration-150 ease-(--ease-out-quint)',
        active ? 'bg-pine-raised text-white hover:text-white' : 'text-on-pine hover:bg-pine-hover-surface hover:text-white',
      )}
    >
      <Icon aria-hidden="true" className={cn('size-5 flex-none', active && 'text-mint')} />
      {label}
    </Link>
  )
}
