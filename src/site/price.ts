import { money } from '@/lib/format'

/** A price of zero is a plan that costs nothing. */
export const price = (amount: string, currency: string) => (Number(amount) === 0 ? 'Gratis' : money(amount, currency))
