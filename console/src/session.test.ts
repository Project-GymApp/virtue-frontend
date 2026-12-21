import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStorage, json, stubFetch } from '@/test/support'
import { api } from './api'
import { getSession, ready, signOut, start } from './session'

const operator = { id: 'o-1', name: 'Julián Rojas', email: 'julian@example.com' }
const access = (accessToken: string, over: object = {}) => ({ accessToken, expiresIn: 45, operator, endsAt: '2027-01-15T20:00:00Z', ...over })
const entered = (accessToken = 'first', over: object = {}) => ({ ...access(accessToken, over), sessionToken: `session of ${accessToken}` })
const sent = (fetch: ReturnType<typeof stubFetch>, suffix: string) =>
  fetch.mock.calls.filter(([url]) => String(url).endsWith(suffix)).map(([, init]) => new Headers(init?.headers).get('Authorization'))

let storage: MemoryStorage
beforeEach(() => {
  storage = new MemoryStorage()
  vi.stubGlobal('sessionStorage', storage)
  vi.useFakeTimers()
})
afterEach(async () => {
  stubFetch({ '/session/end': [json(204)] })
  await signOut()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the console\'s session (015 R-1103)', () => {
  it('keeps the session token for this tab and the access token out of storage', () => {
    start(entered())
    expect(getSession()).toMatchObject({ status: 'in', operator })
    expect([storage.length, storage.getItem('virtue.console.session')]).toEqual([1, 'session of first'])
  })

  it('renews only when a call needs a token and has none fresh, never by itself', async () => {
    const fetch = stubFetch({ '/session/renew': [json(200, access('second'))], '/plans': [json(200, {})] })
    start(entered())
    await api('subscription', '/plans')
    await vi.advanceTimersByTimeAsync(30 * 60_000)
    expect(sent(fetch, '/session/renew')).toHaveLength(0)
    await api('subscription', '/plans')
    expect(sent(fetch, '/session/renew')).toHaveLength(1)
    expect(sent(fetch, '/plans')).toEqual(['Bearer first', 'Bearer second'])
  })

  it('calls that need a token together share one renewal', async () => {
    const fetch = stubFetch({ '/session/renew': [json(200, access('second'))], '/plans': [json(200, {})], '/signups/summary': [json(200, {})] })
    start(entered())
    await vi.advanceTimersByTimeAsync(41_000)
    await Promise.all([api('subscription', '/plans'), api('subscription', '/signups/summary')])
    expect(sent(fetch, '/session/renew')).toHaveLength(1)
  })

  it('when the session is over it asks to enter again, and the same person\'s call goes on', async () => {
    const fetch = stubFetch({ '/session/renew': [json(401)], '/plans': [json(200, { ok: 1 })] })
    start(entered())
    await vi.advanceTimersByTimeAsync(45_000)
    const waiting = api('subscription', '/plans', { body: { name: 'Básico' } })
    await vi.waitFor(() => expect(getSession().status).toBe('reentering'))
    expect(storage.length).toBe(0)
    start(entered('again'))
    await expect(waiting).resolves.toMatchObject({ data: { ok: 1 } })
    expect(sent(fetch, '/plans')).toEqual(['Bearer again'])
  })

  it('another person entering, or leaving, drops what was waiting', async () => {
    for (const leave of [() => start(entered('other', { operator: { ...operator, id: 'o-2' } })), () => void signOut()]) {
      stubFetch({ '/session/renew': [json(401)], '/session/end': [json(204)] })
      start(entered())
      await vi.advanceTimersByTimeAsync(45_000)
      const refused = api('subscription', '/plans').catch((error: unknown) => error)
      await vi.waitFor(() => expect(getSession().status).toBe('reentering'))
      leave()
      expect(await refused).toMatchObject({ type: 'reauth-needed' })
    }
  })

  it('a token a service refuses is renewed once; a wrong own password is not about the session', async () => {
    const fetch = stubFetch({
      '/session/renew': [json(200, access('second'))],
      '/plans': [json(401), json(200, {})],
      '/me/password': [json(401, { type: 'https://virtue.app/errors/invalid-credentials' })],
    })
    start(entered())
    await api('subscription', '/plans')
    expect(sent(fetch, '/plans')).toEqual(['Bearer first', 'Bearer second'])
    await expect(api('auth', '/me/password', { body: {} })).rejects.toMatchObject({ type: 'invalid-credentials' })
    expect(sent(fetch, '/session/renew')).toHaveLength(1)
  })

  it('a reload restores the session, and without one it says so', async () => {
    storage.setItem('virtue.console.session', 'kept')
    const fetch = stubFetch({ '/session/renew': [json(200, access('second'))] })
    await expect(ready()).resolves.toBe(true)
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ sessionToken: 'kept' })
    stubFetch({ '/session/end': [json(204)] })
    await signOut()
    await expect(ready()).resolves.toBe(false)
  })
})
