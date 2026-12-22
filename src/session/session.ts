import { useSyncExternalStore } from 'react'
import { Refusal, refusalFrom } from '@/lib/problem'

export interface Claims {
  tenant: string
  profile: 'STAFF' | 'CLIENT'
  staff: string
  client: string
  perms: string[]
  exp: number
}

export interface Tokens {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

export interface Session {
  status: 'signedOut' | 'active' | 'reauthenticating'
  accessToken?: string
  claims?: Claims
  email?: string
  stay?: boolean
}

const REFRESH_KEY = 'virtue.refresh'
const SLUG_KEY = 'virtue.gym'
const AUTH = '/auth/api/v1/auth'
const RENEW_BEFORE_EXPIRY_MS = 60_000

let current: Session = { status: 'signedOut' }
const listeners = new Set<() => void>()
let renewing: Promise<boolean> | null = null
let renewalTimer: ReturnType<typeof setTimeout> | undefined
let reauth: { promise: Promise<boolean>; resolve: (sameStaff: boolean) => void } | null = null

function set(next: Session) {
  current = next
  for (const listener of listeners) listener()
}

export const getSession = () => current

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useSession(): Session {
  return useSyncExternalStore(subscribe, getSession)
}

export function decodeClaims(token: string): Claims {
  const payload = token.split('.')[1] ?? ''
  const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(json, (char) => char.charCodeAt(0))
  const claims = JSON.parse(new TextDecoder().decode(bytes)) as Partial<Claims>
  const client = typeof claims.client === 'string' ? claims.client : ''
  return {
    tenant: String(claims.tenant),
    profile: client ? 'CLIENT' : 'STAFF',
    staff: typeof claims.staff === 'string' ? claims.staff : '',
    client,
    perms: Array.isArray(claims.perms) ? claims.perms : [],
    exp: Number(claims.exp),
  }
}

const stored = (key: string) => sessionStorage.getItem(key) ?? localStorage.getItem(key)

export const gymSlug = {
  get: () => stored(SLUG_KEY),
  set: (slug: string) => (current.claims?.profile === 'CLIENT' ? localStorage : sessionStorage).setItem(SLUG_KEY, slug),
}

function forgetRefreshToken() {
  sessionStorage.removeItem(REFRESH_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

export function start(tokens: Tokens, email?: string) {
  const claims = decodeClaims(tokens.accessToken)
  const previousStaff = current.claims?.staff
  ;(claims.profile === 'CLIENT' ? localStorage : sessionStorage).setItem(REFRESH_KEY, tokens.refreshToken)
  set({ status: 'active', accessToken: tokens.accessToken, claims, email: email ?? current.email })

  clearTimeout(renewalTimer)
  const delay = Math.max(tokens.expiresIn * 1000 - RENEW_BEFORE_EXPIRY_MS, 0)
  renewalTimer = setTimeout(() => {
    renew()
      .then((renewed) => renewed || reauthenticate())
      .catch(() => {
      })
  }, delay)

  if (reauth) {
    reauth.resolve(previousStaff === claims.staff)
    reauth = null
  }
}

export function renew(): Promise<boolean> {
  renewing ??= (async () => {
    const refreshToken = stored(REFRESH_KEY)
    if (!refreshToken) return false
    let response: Response
    try {
      response = await fetch(`${AUTH}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
    } catch {
      throw new Refusal({ status: 0, type: 'unreachable' })
    }
    if (response.ok) {
      start((await response.json()) as Tokens)
      return true
    }
    if (response.status === 401) {
      forgetRefreshToken()
      return false
    }
    throw await refusalFrom(response)
  })().finally(() => {
    renewing = null
  })
  return renewing
}

export function reauthenticate(): Promise<boolean> {
  if (current.status === 'signedOut') return Promise.resolve(false)
  if (current.claims?.profile === 'CLIENT') return signOut().then(() => false)
  if (!reauth) {
    let resolve!: (sameStaff: boolean) => void
    const promise = new Promise<boolean>((r) => (resolve = r))
    reauth = { promise, resolve }
    set({ ...current, status: 'reauthenticating', accessToken: undefined })
  }
  return reauth.promise
}

export const hasStoredSession = () => current.status !== 'signedOut' || stored(REFRESH_KEY) !== null

export async function ready(): Promise<boolean> {
  if (current.status !== 'signedOut') return true
  return renew()
}

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('virtue-session')
channel?.addEventListener('message', (event: MessageEvent) => {
  if (event.data === 'signed-out') void signOut({ broadcast: false })
})

export async function signOut({ broadcast = true, stay = false } = {}) {
  const refreshToken = stored(REFRESH_KEY)
  const slug = gymSlug.get()
  clearTimeout(renewalTimer)
  sessionStorage.clear()
  forgetRefreshToken()
  if (slug) sessionStorage.setItem(SLUG_KEY, slug)
  reauth?.resolve(false)
  reauth = null
  set({ status: 'signedOut', stay })
  if (broadcast) channel?.postMessage('signed-out')
  if (refreshToken) {
    await fetch(`${AUTH}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      keepalive: true,
    }).catch(() => {
    })
  }
}
