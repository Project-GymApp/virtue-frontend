import { useSyncExternalStore } from 'react'
import { Refusal, refusalFrom } from '@/lib/problem'
import { dataOf, exchange } from '@/lib/transport'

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
  endsAt?: string
}

const KEY = 'virtue.console.session'
const SESSION = '/auth/operator/v1/session'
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
  access = { token: accessToken, until: Date.now() + expiresIn * 1000 }
  set({ status: 'in', operator, endsAt })
  return accessToken
}

export function start({ sessionToken, ...entered }: Entered) {
  const same = current.operator?.id === entered.operator.id
  sessionStorage.setItem(KEY, sessionToken)
  hold(entered)
  reentry?.resolve(same)
  reentry = undefined
}

const post = (path: string, body: unknown, keepalive = false) =>
  exchange(`${SESSION}${path}`, () => ({ method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), keepalive }))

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

export async function tokenFor(refused?: string): Promise<string> {
  if (access && access.token !== refused && Date.now() < access.until - MARGIN_MS) return access.token
  const renewed = await renew()
  if (renewed) return renewed
  if ((await reenter()) && access) return access.token
  throw new Refusal({ status: 0, type: 'reauth-needed' })
}

export const ready = async () => current.status !== 'out' || (await renew()) !== undefined

export const hasStoredSession = () => current.status !== 'out' || sessionStorage.getItem(KEY) !== null

export async function signOut() {
  const sessionToken = sessionStorage.getItem(KEY)
  sessionStorage.clear()
  access = undefined
  reentry?.resolve(false)
  reentry = undefined
  set({ status: 'out' })
  if (sessionToken) await post('/end', { sessionToken }, true).catch(() => undefined)
}
