import { describe, expect, it } from 'vitest'
import { addDays, date, dateTime, dayStart, money, todayIn, zonedInstant, zonedLocal } from './format'

const nbsp = (s: string) => s.replace(/\s/g, ' ')

describe('money', () => {
  it('shows COP without cents and with es-CO grouping', () => {
    expect(nbsp(money(120000, 'COP'))).toBe('$ 120.000')
    expect(nbsp(money('99900.00', 'COP'))).toBe('$ 99.900')
  })

  it('shows cents for currencies that have them', () => {
    expect(nbsp(money(10.5, 'USD'))).toBe('US$ 10,50')
  })
})

describe('dates', () => {
  it('shows a calendar date as written, whatever the timezone', () => {
    expect(date('2026-12-10', 'America/Bogota')).toContain('10')
  })

  it('shows an instant near midnight UTC on the previous day in Bogotá', () => {
    expect(date('2026-12-10T03:00:00Z', 'America/Bogota')).toContain('9')
    expect(date('2026-12-10T03:00:00Z', 'UTC')).toContain('10')
    expect(dateTime('2026-12-10T03:00:00Z', 'America/Bogota')).toMatch(/10:00/)
  })

  it('gives today in the gym timezone', () => {
    const now = new Date('2026-12-10T03:00:00Z')
    expect(todayIn('America/Bogota', now)).toBe('2026-12-09')
    expect(todayIn('UTC', now)).toBe('2026-12-10')
  })
})

describe('day bounds', () => {
  it('starts a day at the gym’s midnight', () => {
    expect(dayStart('2026-12-11', 'America/Bogota')).toBe('2026-12-11T05:00:00.000Z')
    expect(dayStart('2026-12-11', 'Europe/Madrid')).toBe('2026-12-10T23:00:00.000Z')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('turns the gym’s wall clock into an instant and back', () => {
    expect(zonedInstant('2026-12-11T08:30', 'America/Bogota')).toBe('2026-12-11T13:30:00.000Z')
    expect(zonedLocal('2026-12-11T13:30:00.000Z', 'America/Bogota')).toBe('2026-12-11T08:30')
  })
})
