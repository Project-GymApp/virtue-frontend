import { date, dateTime, money } from '@/lib/format'
import { useGym } from '@/shell/gymContext'

/** An amount in the gym's currency, unless the record names its own. Tabular figures. */
export function Money({ amount, currency }: { amount: number | string; currency?: string }) {
  const gym = useGym()
  return <span className="figures">{money(amount, currency ?? gym.currency)}</span>
}

/** A date, or a date and time, in the gym's timezone. */
export function DateText({ value, withTime = false }: { value: string; withTime?: boolean }) {
  const { timezone } = useGym()
  return <time dateTime={value}>{withTime ? dateTime(value, timezone) : date(value, timezone)}</time>
}
