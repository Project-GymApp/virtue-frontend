import { getSession, reauthenticate, renew } from '@/session/session'
import { Refusal, refusalFrom } from './problem'
import { dataOf, exchange } from './transport'

export type Service = 'organization' | 'people' | 'auth' | 'catalog' | 'billing' | 'reporting' | 'subscription' | 'scheduling'

export interface ApiInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  idempotencyKey?: string
  ifMatch?: string
  signal?: AbortSignal
  session?: boolean
  renew?: boolean
  file?: boolean
  cache?: RequestCache
}

export interface ApiResult<T> {
  data: T
  etag: string | null
  filename?: string
}

export async function api<T = unknown>(service: Service, path: string, init: ApiInit = {}): Promise<ApiResult<T>> {
  const method = init.method ?? (init.body === undefined ? 'GET' : 'POST')
  const withSession = init.session ?? true
  let sentToken: string | undefined

  const reach = () =>
    exchange(`/${service}/api/v1${path}`, () => {
      const headers = new Headers({ Accept: init.file ? '*/*' : 'application/json' })
      if (init.body !== undefined) headers.set('Content-Type', 'application/json')
      sentToken = withSession ? getSession().accessToken : undefined
      if (sentToken) headers.set('Authorization', `Bearer ${sentToken}`)
      if (init.idempotencyKey) headers.set('Idempotency-Key', init.idempotencyKey)
      if (init.ifMatch) headers.set('If-Match', init.ifMatch)
      return { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), cache: init.cache, signal: init.signal }
    })

  let response = await reach()
  if (response.status === 401 && withSession && init.renew !== false) {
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
  return { data: await dataOf<T>(response), etag }
}
