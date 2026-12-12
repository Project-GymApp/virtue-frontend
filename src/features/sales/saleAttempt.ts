import { Refusal } from '@/lib/problem'

// One sale attempt (data-model "Sale attempt"): the key is made when the person confirms and every
// resend of that confirmation carries it, so Billing records the sale once however many times it hears
// it. The attempt is kept in sessionStorage until it ends, so a reload resumes it.

export interface Attempt<B> {
  key: string
  body: B
}

export type Outcome<R> =
  | { name: 'done'; result: R }
  /** No answer after the resends: it may or may not be recorded. Retrying with the same key is safe. */
  | { name: 'unknown' }
  /** `409 quote-expired`: quote again; the next confirmation is a new attempt. */
  | { name: 'expired' }
  | { name: 'refused'; refusal: Refusal }

/** Resends by itself after a lost answer, before the person is asked (research R-805). */
export const RESEND_AFTER_MS = [1_000, 3_000]

const storageKey = (id: string) => `virtue.sale.${id}`

export const attempts = {
  /** A new attempt, kept until it ends. */
  start<B>(id: string, body: B): Attempt<B> {
    const attempt = { key: crypto.randomUUID(), body }
    sessionStorage.setItem(storageKey(id), JSON.stringify(attempt))
    return attempt
  },
  /** The attempt a reload left open, if any. */
  find<B>(id: string): Attempt<B> | null {
    const stored = sessionStorage.getItem(storageKey(id))
    return stored ? (JSON.parse(stored) as Attempt<B>) : null
  },
  end(id: string) {
    sessionStorage.removeItem(storageKey(id))
  },
  /** Whether any sale in this tab is still open: nothing may reload the page under it. */
  anyOpen: () => Object.keys(sessionStorage).some((key) => key.startsWith(storageKey(''))),
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Sends the attempt; a lost answer is sent again with the same key, `RESEND_AFTER_MS.length` times,
 * then the outcome is `unknown`. `onResend` lets the screen say it is still trying.
 */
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
