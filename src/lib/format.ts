// Money and dates in the gym's currency and timezone (research R-810). Locale es-CO until a gym in
// another country exists.
const LOCALE = 'es-CO'

/** Currencies the gym charges in whole units, whatever ISO 4217 says about their cents. */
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

/**
 * A calendar date (`2026-12-10`) is shown as written; an instant is shown in the gym's timezone.
 * Reading `2026-12-10` as an instant would make it 9 December in Bogotá.
 */
export function date(iso: string, timezone: string): string {
  const timeZone = DATE_ONLY.test(iso) ? 'UTC' : timezone
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone }).format(new Date(iso))
}

export function dateTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(
    new Date(iso),
  )
}

/** Today's calendar date in the gym's timezone, as `YYYY-MM-DD` (what Reporting's periods take). */
export function todayIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now)
}

/** Midnight of a calendar date in the gym's timezone, as an instant: the bounds Billing's periods take. */
export function dayStart(day: string, timezone: string): string {
  const guess = Date.parse(`${day}T00:00:00Z`)
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(guess)
      .map((part) => [part.type, Number(part.value)]),
  )
  // ponytail: the offset at UTC midnight, off by an hour on a day a DST change happens before local midnight.
  const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - guess
  return new Date(guess - offset).toISOString()
}

/** The calendar date `days` after `day` (`YYYY-MM-DD`). */
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
