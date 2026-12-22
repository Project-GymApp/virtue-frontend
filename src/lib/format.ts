const LOCALE = 'es-CO'

const NO_CENTS = new Set(['COP', 'CLP'])

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function money(amount: number | string, currency: string): string {
  const cents = NO_CENTS.has(currency) ? 0 : 2
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: cents,
    maximumFractionDigits: cents,
  }).format(Number(amount))
}

export function date(iso: string, timezone: string): string {
  const timeZone = DATE_ONLY.test(iso) ? 'UTC' : timezone
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone }).format(new Date(iso))
}

export function dateTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(
    new Date(iso),
  )
}

export function todayIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now)
}

function wallClock(instant: number, timezone: string) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(instant)
      .map((part) => [part.type, Number(part.value)]),
  )
}

export function zonedInstant(local: string, timezone: string): string {
  const guess = Date.parse(`${local}:00Z`)
  const parts = wallClock(guess, timezone)
  const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - guess
  return new Date(guess - offset).toISOString()
}

export function zonedLocal(iso: string, timezone: string): string {
  const p = wallClock(Date.parse(iso), timezone)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${p.year}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}`
}

export const dayStart = (day: string, timezone: string) => zonedInstant(`${day}T00:00`, timezone)

export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export const dayLabel = (day: string) =>
  new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
