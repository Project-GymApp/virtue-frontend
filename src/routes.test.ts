import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { matchRoutes, type MiddlewareFunction } from 'react-router'
import { Refusal } from '@/lib/problem'
import { start } from '@/session/session'
import { MemoryStorage, tokens } from '@/test/support'
import catalog from '@/test/permissions.json'
import { pageFor } from '../vite/pages'
import { entryTarget, navigation, routes, screens, type Screen } from './routes'

// What a session is offered follows its permissions exactly. The catalog is Auth's
// `GET /api/v1/permissions`, copied on 2026-12-11; Scheduling's five (014) added on 2026-12-20.

const shell = routes.find((route) => route.id === 'shell')
const guards = new Map(
  (shell?.children ?? []).map((child) => [child.path, (child.middleware as MiddlewareFunction[])[0]]),
)

/** Whether the route guard lets this session through to the screen. */
function reachable(screen: Screen, perms: string[]): boolean {
  start(tokens({ perms }))
  const guard = guards.get(screen.path)
  if (!guard) throw new Error(`no guard for ${screen.path}`)
  try {
    void guard({} as never, (() => undefined) as never)
    return true
  } catch (error) {
    if (error instanceof Refusal && error.status === 403) return false
    throw error
  }
}

/** The screen cannot be opened without this code: it is in `all`, or it is the only one of `any`. */
const requires = (screen: Screen, code: string) =>
  !!screen.needs?.all?.includes(code) || (screen.needs?.any?.length === 1 && screen.needs.any[0] === code)

const offeredPaths = (perms: string[]) =>
  navigation.flatMap((group) => group.entries).flatMap((entry) => entryTarget(entry, perms) ?? [])

beforeEach(() => {
  vi.stubGlobal('sessionStorage', new MemoryStorage())
  vi.stubGlobal('localStorage', new MemoryStorage())
})
afterEach(() => vi.unstubAllGlobals())

describe('routes and navigation by permission', () => {
  it('names only permissions of the catalog', () => {
    const named = screens.flatMap((screen) => [...(screen.needs?.all ?? []), ...(screen.needs?.any ?? [])])
    expect(named.filter((code) => !catalog.includes(code))).toEqual([])
  })

  it.each(catalog)('without %s, nothing that needs it is reachable or offered', (code) => {
    const perms = catalog.filter((other) => other !== code)
    const needing = screens.filter((screen) => requires(screen, code))
    expect(needing.filter((screen) => reachable(screen, perms)).map((screen) => screen.path)).toEqual([])
    expect(offeredPaths(perms).filter((path) => needing.some((screen) => screen.path === path))).toEqual([])
  })

  it.each(catalog)('with only %s, exactly the screens it satisfies are reachable', (code) => {
    const satisfied = (screen: Screen) => {
      const all = screen.needs?.all ?? []
      const any = screen.needs?.any ?? []
      return all.every((perm) => perm === code) && (any.length === 0 || any.includes(code))
    }
    const wrong = screens.filter((screen) => reachable(screen, [code]) !== satisfied(screen))
    expect(wrong.map((screen) => screen.path)).toEqual([])
    const offeredButClosed = offeredPaths([code]).filter((path) => !reachable(screens.find((screen) => screen.path === path) as Screen, [code]))
    expect(offeredButClosed).toEqual([])
  })

  it('offers every screen to the owner, who holds the whole catalog', () => {
    expect(screens.filter((screen) => !reachable(screen, catalog)).map((screen) => screen.path)).toEqual([])
    expect(offeredPaths(catalog)).toHaveLength(navigation.flatMap((group) => group.entries).length)
  })
})

describe('addresses people already have (015 SC-009)', () => {
  /** Every address of before the public site, with the values an email or a bookmark carries. */
  const before = [
    '/g/energia',
    '/g/energia?volver=%2Fclientes',
    '/g/energia/recuperar',
    '/g/energia/set-password?c=abc',
    '/g/energia/confirm-email?c=abc',
    ...screens.map((screen) => screen.path.replace(/:\w+/g, '0199a1b2-0000-7000-8000-000000000000')),
    '/mi',
    '/mi/horario',
    '/mi/reservas',
    '/mi/historial',
    '/mi/perfil',
  ]

  it.each(before)('%s still opens its page', (address) => {
    const path = address.split('?')[0]
    expect(matchRoutes(routes, address)?.at(-1)?.route.path).not.toBe('*')
    expect(pageFor(path, ['auth', 'catalog'], true)).toBe('/app.html')
  })

  it('the short-code page is at /entrar, and / is the site', () => {
    expect(matchRoutes(routes, '/entrar')?.at(-1)?.route.path).toBe('/entrar')
    expect(matchRoutes(routes, '/')?.at(-1)?.route.path).toBe('*')
    expect(pageFor('/entrar', [], true)).toBe('/app.html')
  })
})
