import { date, dateTime, money } from '@/lib/format'
import { useGym } from '@/shell/gymContext'

export function Money({ amount, currency }: { amount: number | string; currency?: string }) {
  const gym = useGym()
  return <span className="figures">{money(amount, currency ?? gym.currency)}</span>
}

export function DateText({ value, withTime = false }: { value: string; withTime?: boolean }) {
  const { timezone } = useGym()
  return <time dateTime={value}>{withTime ? dateTime(value, timezone) : date(value, timezone)}</time>
}
