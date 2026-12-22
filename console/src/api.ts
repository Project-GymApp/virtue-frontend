import { refusalFrom } from '@/lib/problem'
import { dataOf, exchange } from '@/lib/transport'
import { tokenFor } from './session'

interface ApiInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH'
  body?: unknown
  /** The `ETag` the screen's loader read. */
  ifMatch?: string
  signal?: AbortSignal
  /** A POST that only asks: with no answer it is tried again, and nothing may have been saved. */
  reads?: boolean
  /** False for the entrance and the emailed links, which precede a session. */
  session?: boolean
}

/** Calls `/{service}/operator/v1{path}` on this origin (015 R-1110). Anything but 2xx throws a `Refusal`. */
export async function api<T = undefined>(service: 'auth' | 'organization' | 'subscription', path: string, init: ApiInit = {}): Promise<{ data: T; etag: string | null; status: number }> {
  const send = (token?: string) =>
    exchange(
      `/${service}/operator/v1${path}`,
      () => {
      const headers = new Headers({ Accept: 'application/json' })
      if (init.body !== undefined) headers.set('Content-Type', 'application/json')
      if (token) headers.set('Authorization', `Bearer ${token}`)
      if (init.ifMatch) headers.set('If-Match', init.ifMatch)
      return { method: init.method ?? (init.body === undefined ? 'GET' : 'POST'), headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), signal: init.signal }
      },
      init.reads,
    )

  let response: Response
  if (init.session === false) response = await send()
  else {
    const token = await tokenFor()
    response = await send(token)
    if (response.status === 401) {
      const refusal = await refusalFrom(response)
      // A wrong password on one's own account answers the request, not the session.
      if (refusal.type === 'invalid-credentials') throw refusal
      response = await send(await tokenFor(token))
    }
  }
  if (!response.ok) throw await refusalFrom(response)
  return { data: await dataOf<T>(response), etag: response.headers.get('ETag'), status: response.status }
}
