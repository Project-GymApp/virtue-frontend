import { describe, expect, it } from 'vitest'
import { pageFor } from './pages.ts'

const services = ['auth', 'catalog']

describe('which page answers an address', () => {
  it('the site has a file for each of its pages once built, and one for all while developing', () => {
    expect(['/', '/registro', '/terminos', '/datos-personales'].map((path) => pageFor(path, services, true))).toEqual([
      '/index.html',
      '/registro.html',
      '/terminos.html',
      '/datos-personales.html',
    ])
    expect(pageFor('/registro', services, false)).toBe('/index.html')
  })

  it('files, services and Vite answer for themselves', () => {
    for (const path of ['/favicon.svg', '/sw.js', '/auth/api/v1/roles', '/@vite/client']) expect(pageFor(path, services, true)).toBeUndefined()
  })

  it("a gym's page and its form are the third page, whatever the code", () => {
    for (const path of ['/gimnasio/fuerza-gym', '/gimnasio/fuerza-gym/registro', '/gimnasio/a.b']) {
      expect(pageFor(path, services, true)).toBe('/gym.html')
      expect(pageFor(path, services, false)).toBe('/gym.html')
    }
    expect(pageFor('/gimnasio', services, true)).toBe('/app.html')
  })

  it("the rest is the client's, also what only resembles a service or a site page", () => {
    for (const path of ['/catalogo/planes', '/registro/otro', '/constructor', '/signup/confirm']) expect(pageFor(path, services, true)).toBe('/app.html')
  })
})
