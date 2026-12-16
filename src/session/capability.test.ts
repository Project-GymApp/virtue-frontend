import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStorage } from '@/test/support'
import { loader as confirmEmail } from './ConfirmEmailPage'
import { loader as setPassword } from './SetPasswordPage'

// R-914: an emailed link's capability `c` leaves the address before anything renders or
// requests, and stays only in memory for the page's action.

beforeEach(() => {
  vi.stubGlobal('sessionStorage', new MemoryStorage())
  vi.stubGlobal('localStorage', new MemoryStorage())
})

afterEach(() => vi.unstubAllGlobals())

const args = (url: string) => ({ request: new Request(url), params: { slug: 'norte' }, context: {} }) as never

describe.each([
  ['set-password', setPassword],
  ['confirm-email', confirmEmail],
])('%s link', (path, loader) => {
  it('replaces the address with one without `c`, and keeps the capability in memory', async () => {
    const thrown = await Promise.resolve(loader(args(`http://localhost/g/norte/${path}?c=secret-capability`))).catch((r: unknown) => r)
    expect(thrown).toBeInstanceOf(Response)
    const location = (thrown as Response).headers.get('Location') ?? ''
    expect(location).toBe(`/g/norte/${path}`)
    expect(location).not.toContain('secret-capability')

    await expect(loader(args(`http://localhost${location}`))).resolves.toMatchObject({ hasCapability: true })
  })
})
