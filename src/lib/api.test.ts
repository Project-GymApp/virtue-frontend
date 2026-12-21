import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getSession, signOut, start } from '@/session/session'
import { MemoryStorage, json, stubFetch, tokens } from '@/test/support'
import { api } from './api'
import { TIMEOUT_MS } from './transport'
import { Refusal } from './problem'

const calls = (fetch: ReturnType<typeof stubFetch>, suffix: string) =>
  fetch.mock.calls.filter(([url]) => String(url).endsWith(suffix))

beforeEach(() => {
  vi.stubGlobal('sessionStorage', new MemoryStorage())
  vi.stubGlobal('localStorage', new MemoryStorage())
  start(tokens())
})

afterEach(async () => {
  stubFetch({ '/revoke': [json(204)] })
  await signOut({ broadcast: false })
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('api', () => {
  it('calls the service through this origin with the session and returns data and ETag', async () => {
    const fetch = stubFetch({ '/people/api/v1/clients/c-1': [json(200, { id: 'c-1' }, { ETag: '"3"' })] })
    const result = await api('people', '/clients/c-1')
    expect(result).toEqual({ data: { id: 'c-1' }, etag: '"3"' })
    const headers = new Headers(fetch.mock.calls[0][1]?.headers)
    expect(headers.get('Authorization')).toBe(`Bearer ${getSession().accessToken}`)
  })

  it('passes If-Match and Idempotency-Key through', async () => {
    const fetch = stubFetch({ '/billing/api/v1/enrollments': [json(201, {})] })
    await api('billing', '/enrollments', { body: {}, idempotencyKey: 'k-1', ifMatch: '"7"' })
    const headers = new Headers(fetch.mock.calls[0][1]?.headers)
    expect(headers.get('Idempotency-Key')).toBe('k-1')
    expect(headers.get('If-Match')).toBe('"7"')
  })

  it('renews once on 401 and repeats the call with the new token', async () => {
    const old = getSession().accessToken
    const fetch = stubFetch({
      '/clients': [json(401), json(200, [])],
      '/auth/refresh': [json(200, tokens())],
    })
    await api('people', '/clients')
    expect(calls(fetch, '/auth/refresh')).toHaveLength(1)
    const repeated = new Headers(calls(fetch, '/clients')[1][1]?.headers)
    expect(repeated.get('Authorization')).not.toBe(`Bearer ${old}`)
  })

  it('opens re-authentication when renewal is refused, and repeats when the same person signs in', async () => {
    stubFetch({ '/clients': [json(401), json(200, ['ok'])], '/auth/refresh': [json(401)] })
    const pending = api('people', '/clients')
    await vi.waitFor(() => expect(getSession().status).toBe('reauthenticating'))
    start(tokens({ staff: 's-1' }))
    await expect(pending).resolves.toEqual({ data: ['ok'], etag: null })
  })

  it('gives up with reauth-needed when another person signs in', async () => {
    stubFetch({ '/clients': [json(401)], '/auth/refresh': [json(401)] })
    const pending = api('people', '/clients')
    await vi.waitFor(() => expect(getSession().status).toBe('reauthenticating'))
    start(tokens({ staff: 's-2' }))
    await expect(pending).rejects.toMatchObject({ type: 'reauth-needed' })
  })

  it('renews once for concurrent 401s', async () => {
    let releaseRefresh!: () => void
    const refreshed = new Promise<void>((resolve) => (releaseRefresh = resolve))
    const next = tokens()
    const fetch = stubFetch({
      '/a': [json(401), json(200, 'a')],
      '/b': [json(401), json(200, 'b')],
      '/auth/refresh': [async () => (await refreshed, json(200, next))],
    })
    const both = Promise.all([api('people', '/a'), api('people', '/b')])
    await vi.waitFor(() => expect(calls(fetch, '/auth/refresh')).toHaveLength(1))
    releaseRefresh()
    await expect(both).resolves.toHaveLength(2)
    expect(calls(fetch, '/auth/refresh')).toHaveLength(1)
  })

  it('tries a read once more when there is no answer', async () => {
    const fetch = stubFetch({ '/clients': [new TypeError('offline'), json(200, [])] })
    await api('people', '/clients')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('never repeats a write that got no answer', async () => {
    const fetch = stubFetch({ '/clients': [new TypeError('offline')] })
    const error = await api('people', '/clients', { body: { name: 'Ana' } }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Refusal)
    expect(error).toMatchObject({ status: 0, type: 'no-answer' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('times out after 15 s', async () => {
    vi.useFakeTimers()
    const fetch = stubFetch({
      '/clients': [
        (_url, init) =>
          new Promise<Response>((_resolve, reject) =>
            init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
          ),
      ],
    })
    const pending = api('people', '/clients').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    await expect(pending).resolves.toMatchObject({ type: 'unreachable' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('accepts an answer without a body', async () => {
    stubFetch({ '/auth/recovery': [new Response(null, { status: 202 })] })
    await expect(api('auth', '/auth/recovery', { session: false, body: {} })).resolves.toEqual({ data: undefined, etag: null })
  })

  it('returns a file as a Blob under the name the service gives it', async () => {
    const file = new Response('xlsx', { status: 200, headers: { 'Content-Disposition': 'attachment; filename="pagos-2026-12-01.xlsx"' } })
    stubFetch({ '/reporting/api/v1/exports/e-1/file': [file] })
    const result = await api<Blob>('reporting', '/exports/e-1/file', { file: true })
    expect(result.filename).toBe('pagos-2026-12-01.xlsx')
    expect(await result.data.text()).toBe('xlsx')
  })

  it('throws the service refusal as a Refusal', async () => {
    stubFetch({ '/plans/p-1': [json(409, { type: 'https://virtue.app/errors/plan-archived', correlationId: 'c' })] })
    await expect(api('catalog', '/plans/p-1')).rejects.toMatchObject({ status: 409, type: 'plan-archived', correlationId: 'c' })
  })
})
