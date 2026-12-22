import { Refusal } from '@/lib/problem'

export interface Attempt<B> {
  key: string
  body: B
}

export type Outcome<R> =
  | { name: 'done'; result: R }
  | { name: 'unknown' }
  | { name: 'expired' }
  | { name: 'refused'; refusal: Refusal }

export const RESEND_AFTER_MS = [1_000, 3_000]

const storageKey = (id: string) => `virtue.sale.${id}`

export const attempts = {
  start<B>(id: string, body: B): Attempt<B> {
    const attempt = { key: crypto.randomUUID(), body }
    sessionStorage.setItem(storageKey(id), JSON.stringify(attempt))
    return attempt
  },
  find<B>(id: string): Attempt<B> | null {
    const stored = sessionStorage.getItem(storageKey(id))
    return stored ? (JSON.parse(stored) as Attempt<B>) : null
  },
  end(id: string) {
    sessionStorage.removeItem(storageKey(id))
  },
  anyOpen: () => Object.keys(sessionStorage).some((key) => key.startsWith(storageKey(''))),
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function submit<B, R>(
  attempt: Attempt<B>,
  send: (body: B, key: string) => Promise<R>,
  onResend?: () => void,
  wait: (ms: number) => Promise<unknown> = pause,
): Promise<Outcome<R>> {
  for (let resends = 0; ; resends++) {
    try {
      return { name: 'done', result: await send(attempt.body, attempt.key) }
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      if (error.type === 'quote-expired') return { name: 'expired' }
      if (error.type !== 'no-answer') return { name: 'refused', refusal: error }
      if (resends === RESEND_AFTER_MS.length) return { name: 'unknown' }
      onResend?.()
      await wait(RESEND_AFTER_MS[resends])
    }
  }
}
