import { describe, expect, it } from 'vitest'
import { searchParams } from './api'

describe('client search text', () => {
  it.each([
    ['1.032.456.789', 'document=1032456789'],
    ['1032 456 789', 'document=1032456789'],
    ['AB123456', 'document=AB123456'],
    ['ana@correo.co', 'email=ana%40correo.co'],
    ['María José', 'q=Mar%C3%ADa+Jos%C3%A9'],
    ['Calle 5', 'q=Calle+5'],
    ['  ', ''],
  ])('%s searches as %s', (typed, query) => {
    expect(searchParams(typed).toString()).toBe(query)
  })
})
