import { describe, expect, it } from 'vitest'
import { SHORT_CODE, shortCodeFrom } from './shortCode'

describe('the short code proposed from a name', () => {
  it.each([
    ['Gimnasio Norte', 'gimnasio-norte'],
    ['  CrossFit Ñandú & Cía. ', 'crossfit-nandu-cia'],
    ['Músculo+Fuerza 24/7', 'musculo-fuerza-24-7'],
    ['¡Fit!', 'fit'],
  ])('%s', (name, code) => expect(shortCodeFrom(name)).toBe(code))

  it.each(['', 'A1', '¡!', '健身房', '--'])('nothing from %j', (name) => expect(shortCodeFrom(name)).toBe(''))

  it('is cut to what the rules take, never ending in a hyphen', () => {
    for (const name of ['x'.repeat(80), `${'x'.repeat(39)} largo`, `${'x'.repeat(38)} y mucho más`, `-${'y'.repeat(60)}`]) {
      const code = shortCodeFrom(name)
      expect(code).toMatch(SHORT_CODE)
      expect(code.length).toBeGreaterThanOrEqual(38)
    }
  })
})
