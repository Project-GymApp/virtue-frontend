import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { CaretUpDownIcon, KeyIcon, MagnifyingGlassIcon, SignOutIcon, UserCircleIcon } from '@phosphor-icons/react'
import { Mark } from '@/components/brand/Logo'
import { searchText } from '@/lib/searchText'
import { cn, initials } from '@/lib/utils'
import { entryTarget, navigation } from '@/routes'
import { useCan } from '@/session/can'
import { signOut, useSession } from '@/session/session'
import { useShellData, useWorkingBranch, workingBranch } from './gymContext'

function ClientSearch({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)

  // "/" focuses the search from anywhere but a field being typed in.
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key !== '/' || target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (!input.current?.offsetParent) return
      event.preventDefault()
      input.current.focus()
    }
    document.addEventListener('keydown', focus)
    return () => document.removeEventListener('keydown', focus)
  }, [])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    searchText.set('clients', input.current?.value.trim() ?? '')
    if (input.current) input.current.value = ''
    onNavigate?.()
    void navigate('/clientes')
  }

  return (
    <search className="mx-1">
      <form onSubmit={submit}>
      <label className="flex h-control items-center gap-2 rounded-md border border-pine-line bg-pine-sunk px-2.5 text-on-pine-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-mint">
        <MagnifyingGlassIcon aria-hidden="true" className="size-4 flex-none" />
        <span className="sr-only">Buscar cliente</span>
        <input
          ref={input}
          type="search"
          placeholder="Buscar cliente"
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-on-pine-muted"
        />
        <kbd aria-hidden="true" className="rounded-sm border border-pine-line px-1.5 text-xs">
          /
        </kbd>
      </label>
      </form>
    </search>
  )
}

function AccountMenu() {
  const session = useSession()
  const [open, setOpen] = useState(false)
  const name = session.email ?? 'Tu cuenta'
  const item =
    'flex h-control w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-on-pine no-underline hover:bg-pine-hover-surface hover:text-white'
  return (
    <div className="flex flex-col gap-1">
      {open && (
        <ul id="menu-cuenta" className="flex flex-col gap-0.5 rounded-lg bg-pine-sunk p-1">
          <li>
            <Link to="/cuenta" className={item} onClick={() => setOpen(false)}>
              <KeyIcon aria-hidden="true" className="size-5" />
              Cambiar contraseña
            </Link>
          </li>
          <li>
            <button type="button" className={cn(item, 'cursor-pointer')} onClick={() => void signOut()}>
              <SignOutIcon aria-hidden="true" className="size-5" />
              Cerrar sesión
            </button>
          </li>
        </ul>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="menu-cuenta"
        aria-label={`Tu cuenta${session.email ? `, ${session.email}` : ''}`}
        onClick={() => setOpen(!open)}
        className="flex min-h-control w-full cursor-pointer items-center gap-2.5 rounded-lg bg-pine-hover-surface p-2 text-left text-white"
      >
        {session.email ? (
          <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-full bg-mint text-xs font-semibold text-[#0e2f26]">
            {initials(session.email)}
          </span>
        ) : (
          <UserCircleIcon aria-hidden="true" className="size-8 flex-none text-mint" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
        <CaretUpDownIcon aria-hidden="true" className="size-4 flex-none" />
      </button>
    </div>
  )
}

/** The side bar's content: gym, working branch, client search, the areas this session may open, account. */
export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { gym, branches } = useShellData()
  const branchId = useWorkingBranch()
  const canDo = useCan()
  const perms = useSession().claims?.perms ?? []
  const { pathname } = useLocation()

  const groups = navigation
    .map((group) => ({
      ...group,
      entries: group.entries.flatMap((entry) => {
        const target = entryTarget(entry, perms)
        return target ? [{ ...entry, target }] : []
      }),
    }))
    .filter((group) => group.entries.length > 0)

  return (
    <div className="flex h-full flex-col gap-5 px-3 pt-4.5 pb-3.5">
      <div className="flex flex-col gap-2.5 px-1">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-pine-raised text-sm font-bold">
            {initials(gym.name)}
          </span>
          <span className="text-base font-semibold tracking-[-0.01em]">{gym.name}</span>
        </div>
        {branches.length > 0 && (
          <label className="relative">
            <span className="sr-only">Sede de trabajo</span>
            <select
              value={branchId ?? ''}
              onChange={(event) => workingBranch.set(event.target.value)}
              className="h-control w-full cursor-pointer appearance-none rounded-md border border-pine-line bg-transparent pr-8 pl-2.5 text-sm text-on-pine [&>option]:bg-surface [&>option]:text-ink"
            >
              {branches.map((branch) => (
                <option key={branch.branchId} value={branch.branchId}>
                  {/^sede\b/i.test(branch.name) ? branch.name : `Sede ${branch.name}`}
                </option>
              ))}
            </select>
            <CaretUpDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-on-pine" />
          </label>
        )}
      </div>

      {canDo({ all: ['clients.read'] }) && <ClientSearch onNavigate={onNavigate} />}

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-4.5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label ?? 'main'} className="flex flex-col gap-0.5">
            {group.label && <p className="mx-3 mb-1.5 text-xs font-semibold text-on-pine-muted">{group.label}</p>}
            {group.entries.map((entry) => {
              const active = entry.to.some((path) => pathname === path || pathname.startsWith(`${path}/`))
              const Icon = entry.icon
              return (
                <Link
                  key={entry.label}
                  to={entry.target}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-control items-center gap-3 rounded-md px-3 text-[0.906rem] font-medium no-underline transition-colors duration-150 ease-(--ease-out-quint)',
                    active ? 'bg-pine-raised text-white hover:text-white' : 'text-on-pine hover:bg-pine-hover-surface hover:text-white',
                  )}
                >
                  <Icon aria-hidden="true" className={cn('size-5 flex-none', active && 'text-mint')} />
                  {entry.label}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="flex flex-col gap-2.5">
        <AccountMenu />
        <span className="flex items-center gap-1.5 px-2 text-xs text-on-pine-muted">
          <Mark size={14} tone="pine" />
          virtue
        </span>
      </div>
    </div>
  )
}
