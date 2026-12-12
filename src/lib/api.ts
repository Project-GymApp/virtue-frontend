import { getSession, reauthenticate, renew } from '@/session/session'
import { Refusal, refusalFrom } from './problem'

export type Service = 'organization' | 'people' | 'auth' | 'catalog' | 'billing' | 'reporting' | 'subscription'

export interface ApiInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Sale attempts only: one key per attempt (contracts/service-usage.md). */
  idempotencyKey?: string
  /** The `ETag` the screen's loader read. */
  ifMatch?: string
  signal?: AbortSignal
  /** False for Auth's sign-in family, which precedes a session. */
  session?: boolean
  /**
   * False where a `401` answers the request itself, not the session: changing one's own password
   * with a wrong current one. The token is fresh anyway: it is renewed a minute before it expires.
   */
  renew?: boolean
  /** A file, not JSON: `data` is its Blob and `filename` the name `Content-Disposition` gives. */
  file?: boolean
  /** `no-cache`: past the browser's copy, when this client knows the answer changed. */
  cache?: RequestCache
}

export interface ApiResult<T> {
  data: T
  etag: string | null
  filename?: string
}

export const TIMEOUT_MS = 15_000

/**
 * Calls `/{service}/api/v1{path}` on this origin (research R-801, R-805). A `401` renews the session
 * once and repeats the call once; still refused, it waits for re-authentication. A read with no answer
 * is tried once more; a write never is, since it may have been saved. Anything but 2xx throws a `Refusal`.
 */
export async function api<T = unknown>(service: Service, path: string, init: ApiInit = {}): Promise<ApiResult<T>> {
  const method = init.method ?? (init.body === undefined ? 'GET' : 'POST')
  const isRead = method === 'GET'
  const withSession = init.session ?? true
  let sentToken: string | undefined

  const send = async () => {
    const headers = new Headers({ Accept: init.file ? '*/*' : 'application/json' })
    if (init.body !== undefined) headers.set('Content-Type', 'application/json')
    sentToken = withSession ? getSession().accessToken : undefined
    if (sentToken) headers.set('Authorization', `Bearer ${sentToken}`)
    if (init.idempotencyKey) headers.set('Idempotency-Key', init.idempotencyKey)
    if (init.ifMatch) headers.set('If-Match', init.ifMatch)

    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS)
    try {
      return await fetch(`/${service}/api/v1${path}`, {
        method,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        cache: init.cache,
        signal: init.signal ? AbortSignal.any([init.signal, timeout.signal]) : timeout.signal,
      })
    } finally {
      clearTimeout(timer)
    }
  }

  const reach = async (): Promise<Response> => {
    try {
      return await send()
    } catch (error) {
      if (init.signal?.aborted) throw error
      if (!isRead) throw new Refusal({ status: 0, type: 'no-answer' })
    }
    try {
      return await send()
    } catch (error) {
      if (init.signal?.aborted) throw error
      throw new Refusal({ status: 0, type: 'unreachable' })
    }
  }

  let response = await reach()
  if (response.status === 401 && withSession && init.renew !== false) {
    // Another call may have renewed while this one was out: then just repeat it.
    const renewed = getSession().accessToken !== sentToken || (await renew())
    if (renewed) response = await reach()
    if (response.status === 401) {
      if (!(await reauthenticate())) throw new Refusal({ status: 0, type: 'reauth-needed' })
      response = await reach()
    }
  }

  if (!response.ok) throw await refusalFrom(response)
  const etag = response.headers.get('ETag')
  if (init.file) {
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const filename = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1]
    return { data: (await response.blob()) as T, etag, filename: filename ? decodeURIComponent(filename) : undefined }
  }
  // 202 and 204 may come without a body.
  const text = await response.text()
  const data = (text ? JSON.parse(text) : undefined) as T
  return { data, etag }
}
