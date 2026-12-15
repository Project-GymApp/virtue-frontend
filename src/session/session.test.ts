import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStorage, json, stubFetch, tokens } from '@/test/support'
import { getSession, gymSlug, renew, signOut, start } from './session'

let storage: MemoryStorage
let local: MemoryStorage

beforeEach(() => {
  storage = new MemoryStorage()
  local = new MemoryStorage()
  vi.stubGlobal('sessionStorage', storage)
  vi.stubGlobal('localStorage', local)
})

afterEach(() => vi.unstubAllGlobals())

describe('session', () => {
  it('decodes the claims of a new token pair and keeps the refresh token in sessionStorage', () => {
    const pair = tokens({ staff: 's-9', perms: ['payments.read'] })
    start(pair, 'ana@norte.co')
    expect(getSession()).toMatchObject({ status: 'active', email: 'ana@norte.co', claims: { staff: 's-9', perms: ['payments.read'] } })
    expect(storage.getItem('virtue.refresh')).toBe(pair.refreshToken)
  })

  it('renews once shortly before expiry, even when the device clock is off', async () => {
    const pair = tokens() // exp by Auth's clock
    vi.useFakeTimers({ now: Date.now() + 60 * 60_000 }) // the device's clock, an hour ahead
    const fetch = stubFetch({ '/auth/refresh': [json(200, tokens()), json(200, tokens())] })
    start(pair)
    await vi.advanceTimersByTimeAsync(8 * 60_000)
    expect(fetch).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('signs out: revokes, clears the tab except the gym slug, and tells the other tabs', async () => {
    const pair = tokens()
    start(pair)
    gymSlug.set('norte')
    storage.setItem('virtue.search.clients', '1032')
    const fetch = stubFetch({ '/auth/revoke': [json(204)] })
    const otherTab = new BroadcastChannel('virtue-session')
    const heard = new Promise((resolve) => otherTab.addEventListener('message', (e) => resolve(e.data), { once: true }))

    await signOut()

    expect(getSession().status).toBe('signedOut')
    expect(storage.length).toBe(1)
    expect(gymSlug.get()).toBe('norte')
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ refreshToken: pair.refreshToken })
    await expect(heard).resolves.toBe('signed-out')
    otherTab.close()
  })

  it('013 R-907: a client session is a CLIENT profile kept in localStorage, so closing the app keeps it', () => {
    const pair = tokens({ client: 'c-7' })
    start(pair)
    gymSlug.set('norte')
    expect(getSession().claims).toMatchObject({ profile: 'CLIENT', client: 'c-7', staff: '', perms: [] })
    expect(local.getItem('virtue.refresh')).toBe(pair.refreshToken)
    expect(storage.getItem('virtue.refresh')).toBeNull()
    expect(gymSlug.get()).toBe('norte')
  })

  it('013 R-907: a refused renewal forgets the client refresh token; sign-out clears both storages', async () => {
    start(tokens({ client: 'c-7' }))
    stubFetch({ '/auth/refresh': [json(401)], '/auth/revoke': [json(204)] })
    await expect(renew()).resolves.toBe(false)
    expect(local.getItem('virtue.refresh')).toBeNull()

    start(tokens({ client: 'c-7' }))
    await signOut()
    expect(local.getItem('virtue.refresh')).toBeNull()
    expect(storage.getItem('virtue.refresh')).toBeNull()
  })

  it('signs out when another tab does', async () => {
    start(tokens())
    stubFetch({ '/auth/revoke': [json(204)] })
    const otherTab = new BroadcastChannel('virtue-session')
    otherTab.postMessage('signed-out')
    await vi.waitFor(() => expect(getSession().status).toBe('signedOut'))
    otherTab.close()
  })
})
