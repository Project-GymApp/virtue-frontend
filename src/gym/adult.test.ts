import { expect, it } from 'vitest'
import { isAdult } from './adult'

it('counts eighteen years by the calendar', () => {
  expect(isAdult('2008-12-23', '2026-12-23')).toBe(true)
  expect(isAdult('2008-12-24', '2026-12-23')).toBe(false)
  expect(isAdult('1950-01-01', '2026-12-23')).toBe(true)
  expect(isAdult('2009-01-01', '2026-12-23')).toBe(false)
})
