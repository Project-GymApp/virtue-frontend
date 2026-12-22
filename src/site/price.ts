import { money } from '@/lib/format'

export const price = (amount: string, currency: string) => (Number(amount) === 0 ? 'Gratis' : money(amount, currency))
