import { describe, expect, it } from 'vitest'
import { gymAddress } from './address'

describe("the gym's two addresses", () => {
  it('its page and its form, with the code as it was written', () => {
    expect(gymAddress('/gimnasio/Fuerza-Gym')).toEqual({ code: 'Fuerza-Gym', form: false })
    expect(gymAddress('/gimnasio/fuerza/registro')).toEqual({ code: 'fuerza', form: true })
    expect(gymAddress('/gimnasio/fuerza/')).toEqual({ code: 'fuerza', form: false })
  })

  it('nothing else names a gym', () => {
    for (const path of ['/gimnasio/', '/gimnasio/a b', '/gimnasio/%2e%2e', '/gimnasio/fuerza/otra', '/gimnasio/fuerza/registro/x']) expect(gymAddress(path)).toBeUndefined()
  })
})
