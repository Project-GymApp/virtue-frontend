export type DurationUnit = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'

export const UNITS: Record<DurationUnit, readonly [string, string]> = { DAY: ['día', 'días'], WEEK: ['semana', 'semanas'], MONTH: ['mes', 'meses'], YEAR: ['año', 'años'] }

export const duration = (value: number, unit: DurationUnit) => `${value} ${UNITS[unit][value === 1 ? 0 : 1]}`
