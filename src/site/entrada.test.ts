import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const file = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const key = /REFRESH_KEY = '([^']+)'/.exec(file('../session/session.ts'))?.[1] ?? ''

function open(pathname: string, stored: { session?: string; local?: string }): string | undefined {
  let went: string | undefined
  const storage = (held?: string) => ({ getItem: (name: string) => (name === held ? 'token' : null) })
  runInNewContext(file('../../public/entrada.js'), {
    location: { pathname, replace: (to: string) => (went = to) },
    sessionStorage: storage(stored.session),
    localStorage: storage(stored.local),
  })
  return went
}

describe('who the site sends to their own area', () => {
  it("a staff session or a client's, under the client's own key", () => {
    expect(key).not.toBe('')
    expect(open('/', { session: key })).toBe('/inicio')
    expect(open('/', { local: key })).toBe('/inicio')
  })

  it('nobody else, and only from the main address', () => {
    expect(open('/', {})).toBeUndefined()
    expect(open('/terminos', { session: key })).toBeUndefined()
  })

  it('a browser without storage stays on the site', () => {
    expect(() => runInNewContext(file('../../public/entrada.js'), { location: { pathname: '/' } })).not.toThrow()
  })
})
