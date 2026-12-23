import { Refusal, refusalFrom } from './problem'
import { dataOf, exchange } from './transport'

export async function publicCall<T>(service: string, path: string, { body, signal }: { body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await exchange(`/${service}/public/v1${path}`, () => ({
    signal,
    cache: 'no-store',
    ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }))
  if (response.status === 429) {
    throw new Refusal({ status: 429, type: 'rate-limited', extensions: { retryAfter: Number(response.headers.get('Retry-After')) || 3600 } })
  }
  if (!response.ok) throw await refusalFrom(response)
  return dataOf<T>(response)
}

export function nextTry(refusal: Refusal, now = Date.now()): string {
  const at = new Date(now + Number(refusal.extensions.retryAfter) * 1000)
  return `a las ${new Intl.DateTimeFormat('es-CO', { timeStyle: 'short' }).format(at)}`
}
