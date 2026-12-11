import { describe, expect, it } from 'vitest'
import { safeReturn } from './guards'

describe('safeReturn', () => {
  it('returns to a path of this client', () => {
    expect(safeReturn('/clientes/c-1?estado=ACTIVE')).toBe('/clientes/c-1?estado=ACTIVE')
  })

  it('never leaves for another site or back to a sign-in page', () => {
    for (const volver of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/g/norte']) {
      expect(safeReturn(volver)).toBe('/inicio')
    }
  })
})
