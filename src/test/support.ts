import { vi } from 'vitest'

/** sessionStorage for logic tests, which run without a DOM. */
export class MemoryStorage implements Storage {
  private items = new Map<string, string>()
  get length() {
    return this.items.size
  }
  clear() {
    this.items.clear()
  }
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.items.delete(key)
  }
  setItem(key: string, value: string) {
    this.items.set(key, value)
  }
}

export function token(claims: { staff?: string; perms?: string[]; client?: string; expInSeconds?: number } = {}) {
  const exp = Math.floor(Date.now() / 1000) + (claims.expInSeconds ?? 600)
  const payload = claims.client
    ? { jti: crypto.randomUUID(), tenant: 't-1', client: claims.client, exp }
    : { jti: crypto.randomUUID(), tenant: 't-1', staff: claims.staff ?? 's-1', perms: claims.perms ?? ['clients.read'], exp }
  const base64url = btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `header.${base64url}.signature`
}

export function tokens(claims?: Parameters<typeof token>[0]) {
  return { accessToken: token(claims), refreshToken: crypto.randomUUID(), expiresIn: 600 }
}

export const json = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>

/** A fetch stub answering by URL suffix; each route's answers are used in order, the last one repeats. */
export function stubFetch(routes: Record<string, Array<Response | Handler | Error>>) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init = {}) => {
    const url = String(input)
    const key = Object.keys(routes).find((suffix) => url.endsWith(suffix))
    if (!key) throw new Error(`unexpected call ${url}`)
    const answers = routes[key]
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    if (answer instanceof Error) throw answer
    if (typeof answer === 'function') return answer(url, init)
    if (!answer) throw new Error(`no answer left for ${url}`)
    return answer.clone()
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
