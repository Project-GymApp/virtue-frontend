import { useSyncExternalStore } from 'react'
import { Refusal, refusalFrom } from '@/lib/problem'
import { dataOf, exchange } from '@/lib/transport'

// The console's session in this tab (015 R-1103): the session token in sessionStorage, the access token
// in memory. Nothing renews by itself: only a call that needs a token does, so 30 minutes without using
// the console end the session on the server.

export interface Operator {
  id: string
  name: string
  email: string
}

export interface Access {
  accessToken: string
  expiresIn: number
  operator: Operator
  endsAt: string
}

export interface Entered extends Access {
  sessionToken: string
}

interface Session {
  status: 'out' | 'in' | 'reentering'
  operator?: Operator
  /** 12 hours after entering, whatever happens meanwhile. */
  endsAt?: string
}

const KEY = 'virtue.console.session'
const SESSION = '/auth/operator/v1/session'
/** A token this close to its end is not sent: it could expire on the way. */
const MARGIN_MS = 5_000

let current: Session = { status: 'out' }
let access: { token: string; until: number } | undefined
let renewing: Promise<string | undefined> | undefined
let reentry: { promise: Promise<boolean>; resolve: (sameOperator: boolean) => void } | undefined
const listeners = new Set<() => void>()

function set(next: Session) {
  current = next
  for (const listener of listeners) listener()
}

export const getSession = () => current

export function useSession(): Session {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getSession)
}

function hold({ accessToken, expiresIn, operator, endsAt }: Access) {
  // From expiresIn, not the token's own clock: this device's may be off.
  access = { token: accessToken, until: Date.now() + expiresIn * 1000 }
  set({ status: 'in', operator, endsAt })
  return accessToken
}

/** After entering, or setting one's access. Waiting calls go on only if it is the same person. */
export function start({ sessionToken, ...entered }: Entered) {
  const same = current.operator?.id === entered.operator.id
  sessionStorage.setItem(KEY, sessionToken)
  hold(entered)
  reentry?.resolve(same)
  reentry = undefined
}

const post = (path: string, body: unknown, keepalive = false) =>
  exchange(`${SESSION}${path}`, () => ({ method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), keepalive }))

/** One renewal at a time: calls that need a token together share it. Undefined when the session ended. */
function renew(): Promise<string | undefined> {
  renewing ??= (async () => {
    const sessionToken = sessionStorage.getItem(KEY)
    if (!sessionToken) return undefined
    const response = await post('/renew', { sessionToken })
    if (response.ok) return hold(await dataOf<Access>(response))
    if (response.status !== 401) throw await refusalFrom(response)
    sessionStorage.removeItem(KEY)
    access = undefined
    return undefined
  })().finally(() => (renewing = undefined))
  return renewing
}

/** The session is over: the entrance opens over the screen. True when the same person came back in. */
function reenter(): Promise<boolean> {
  if (current.status === 'out') return Promise.resolve(false)
  if (!reentry) {
    let resolve!: (sameOperator: boolean) => void
    const promise = new Promise<boolean>((r) => (resolve = r))
    reentry = { promise, resolve }
    set({ ...current, status: 'reentering' })
  }
  return reentry.promise
}

/** A token good for one call, renewing or asking to enter again if it must. `refused` is one a service just rejected. */
export async function tokenFor(refused?: string): Promise<string> {
  if (access && access.token !== refused && Date.now() < access.until - MARGIN_MS) return access.token
  const renewed = await renew()
  if (renewed) return renewed
  if ((await reenter()) && access) return access.token
  throw new Refusal({ status: 0, type: 'reauth-needed' })
}

/** Restores the session after a reload. False when this tab has none. */
export const ready = async () => current.status !== 'out' || (await renew()) !== undefined

export const hasStoredSession = () => current.status !== 'out' || sessionStorage.getItem(KEY) !== null

export async function signOut() {
  const sessionToken = sessionStorage.getItem(KEY)
  sessionStorage.clear()
  access = undefined
  reentry?.resolve(false)
  reentry = undefined
  set({ status: 'out' })
  // A lost answer leaves the session to end by itself.
  if (sessionToken) await post('/end', { sessionToken }, true).catch(() => undefined)
}
