import { useSyncExternalStore } from 'react'
import { Refusal, refusalFrom } from '@/lib/problem'

// The session of this tab: the access token in memory, the
// refresh token and the gym's slug in sessionStorage, so a reload keeps the session and closing the
// tab ends it. A client's session (013 R-907) keeps them in localStorage instead: a phone stays
// signed in across closing the app, for the 30 days Auth allows between renewals.

export interface Claims {
  tenant: string
  /** Which area this session opens: a staff session names `staff`, a client session `client`. */
  profile: 'STAFF' | 'CLIENT'
  /** Empty in a client session. */
  staff: string
  /** Empty in a staff session. */
  client: string
  /** Always empty in a client session. */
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
  /** Typed at sign-in, shown as the signed-in person; gone after a reload. */
  email?: string
  /** Signed out by a page the person is going to (set-password): the shell does not send them away. */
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

/** Claims are decoded without verification: display only. The services check the token. */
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

/** This tab's own storage first; a client's, kept across closing the app, after. */
const stored = (key: string) => sessionStorage.getItem(key) ?? localStorage.getItem(key)

export const gymSlug = {
  get: () => stored(SLUG_KEY),
  set: (slug: string) => (current.claims?.profile === 'CLIENT' ? localStorage : sessionStorage).setItem(SLUG_KEY, slug),
}

function forgetRefreshToken() {
  sessionStorage.removeItem(REFRESH_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

/**
 * Holds a new token pair: after sign-in, renewal, a secret change or re-authentication. A pending
 * re-authentication resumes its calls only when the same staff member signed in.
 */
export function start(tokens: Tokens, email?: string) {
  const claims = decodeClaims(tokens.accessToken)
  const previousStaff = current.claims?.staff
  ;(claims.profile === 'CLIENT' ? localStorage : sessionStorage).setItem(REFRESH_KEY, tokens.refreshToken)
  set({ status: 'active', accessToken: tokens.accessToken, claims, email: email ?? current.email })

  clearTimeout(renewalTimer)
  // From expiresIn, not exp: a device clock that is off would make every new token look expired.
  const delay = Math.max(tokens.expiresIn * 1000 - RENEW_BEFORE_EXPIRY_MS, 0)
  renewalTimer = setTimeout(() => {
    renew()
      .then((renewed) => renewed || reauthenticate())
      .catch(() => {
        // No answer: the next call's 401 tries again.
      })
  }, delay)

  if (reauth) {
    reauth.resolve(previousStaff === claims.staff)
    reauth = null
  }
}

/**
 * Renews with the refresh token. One renewal at a time: concurrent callers share it. Resolves false
 * when Auth refuses (the token is gone); throws a `Refusal` when Auth gives no answer.
 */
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

/**
 * Renewal was refused: the re-authentication dialog opens over the screen. Resolves true when the same
 * staff member signs in again (the waiting calls repeat), false for another person or a sign-out.
 */
export function reauthenticate(): Promise<boolean> {
  if (current.status === 'signedOut') return Promise.resolve(false)
  // A client has no dialog over a shift's work to keep: the client area goes back to sign-in.
  if (current.claims?.profile === 'CLIENT') return signOut().then(() => false)
  if (!reauth) {
    let resolve!: (sameStaff: boolean) => void
    const promise = new Promise<boolean>((r) => (resolve = r))
    reauth = { promise, resolve }
    set({ ...current, status: 'reauthenticating', accessToken: undefined })
  }
  return reauth.promise
}

/** This tab holds a session, restored or not yet. */
export const hasStoredSession = () => current.status !== 'signedOut' || stored(REFRESH_KEY) !== null

/** Restores the session after a reload. False when this tab has none. */
export async function ready(): Promise<boolean> {
  if (current.status !== 'signedOut') return true
  return renew()
}

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('virtue-session')
channel?.addEventListener('message', (event: MessageEvent) => {
  if (event.data === 'signed-out') void signOut({ broadcast: false })
})

/**
 * Revokes this tab's refresh token, clears everything the tab kept except the gym's slug, and tells
 * every other tab of the client to sign out too.
 */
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
      // 204 always; a lost answer leaves the token to expire.
    })
  }
}
