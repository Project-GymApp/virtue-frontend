import { useEffect, useEffectEvent, useState } from 'react'
import { Refusal } from '@/lib/problem'
import { quote, type Quote, type Sale } from './api'

export interface Held {
  sale: Sale
  quote: Quote
  /** The total shown before Billing quoted again with a different one: pointed out before charging. */
  changedFrom: number | null
}

async function quoteAgain(held: Held): Promise<Held> {
  const fresh = await quote(held.sale)
  return { sale: held.sale, quote: fresh, changedFrom: fresh.total === held.quote.total ? held.changedFrom : held.quote.total }
}

/**
 * "Ir a cobrar": one quote, whose figures hold until `expiresAt`. Then it is quoted again by itself;
 * nothing is shown unless the total changed (spec US3-3, Q2).
 */
export function useHeldQuote(onRefused: (refusal: Refusal) => void) {
  const [held, setHeld] = useState<Held | null>(null)

  const again = (current: Held) =>
    quoteAgain(current).then(setHeld, (error: unknown) => {
      setHeld(null)
      if (error instanceof Refusal) onRefused(error)
      else throw error
    })

  const expired = useEffectEvent((current: Held) => void again(current))
  useEffect(() => {
    if (!held) return
    const timer = setTimeout(() => expired(held), Math.max(Date.parse(held.quote.expiresAt) - Date.now(), 0))
    return () => clearTimeout(timer)
  }, [held])

  return {
    held,
    take: async (sale: Sale) => setHeld({ sale, quote: await quote(sale), changedFrom: null }),
    /** After `409 quote-expired`. */
    again: () => (held ? again(held) : Promise.resolve()),
    drop: () => setHeld(null),
  }
}
