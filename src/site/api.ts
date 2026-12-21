import { Refusal, refusalFrom } from '@/lib/problem'
import { dataOf, exchange } from '@/lib/transport'
import type { OfferedPlan } from './PlanCard'

export type Period = 'MONTHLY' | 'YEARLY'

export interface SignupOptions {
  plans: (OfferedPlan & { id: string })[]
  countrySettings: { currency: string; timezone: string; label: string }[]
}

/** The sign-up surface: no session. A `429` carries `retryAfter`, in seconds. */
export async function call<T>(path: string, { body, signal }: { body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await exchange(`/subscription/public/v1${path}`, () => ({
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

export const signupOptions = (signal?: AbortSignal) => call<SignupOptions>('/signup-options', { signal })

/** When to try again after a `429`: "a las 3:40 p. m.". */
export function nextTry(refusal: Refusal, now = Date.now()): string {
  const at = new Date(now + Number(refusal.extensions.retryAfter) * 1000)
  return `a las ${new Intl.DateTimeFormat('es-CO', { timeStyle: 'short' }).format(at)}`
}
