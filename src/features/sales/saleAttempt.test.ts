import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Refusal } from '@/lib/problem'
import { MemoryStorage } from '@/test/support'
import { attempts, submit } from './saleAttempt'

const lost = () => new Refusal({ status: 0, type: 'no-answer' })
const noWait = async () => undefined
type Send = (body: unknown, key: string) => Promise<unknown>

beforeEach(() => vi.stubGlobal('sessionStorage', new MemoryStorage()))

describe('a sale attempt', () => {
  it('resends a lost answer twice with the same key, then says it is not known yet', async () => {
    const send = vi.fn<Send>().mockRejectedValue(lost())
    const attempt = attempts.start('inscribir:c1', { quoteId: 'q1', amount: 148000 })

    expect(await submit(attempt, send, undefined, noWait)).toEqual({ name: 'unknown' })
    expect(send).toHaveBeenCalledTimes(3)
    expect(new Set(send.mock.calls.map(([, key]) => key))).toEqual(new Set([attempt.key]))
  })

  it('takes the answer a resend brings: Billing returns the first one for that key', async () => {
    const send = vi.fn<Send>().mockRejectedValueOnce(lost()).mockResolvedValueOnce({ paymentId: 'p1' })
    const onResend = vi.fn<() => void>()
    expect(await submit(attempts.start('x', {}), send, onResend, noWait)).toEqual({ name: 'done', result: { paymentId: 'p1' } })
    expect(onResend).toHaveBeenCalledTimes(1)
  })

  it('survives a reload: the same key and body come back until the attempt ends', () => {
    const attempt = attempts.start('renovar:c1', { quoteId: 'q1' })
    expect(attempts.find('renovar:c1')).toEqual(attempt)
    attempts.end('renovar:c1')
    expect(attempts.find('renovar:c1')).toBeNull()
  })

  it('ends on an expired quote, and the next confirmation is a new key', async () => {
    const send = vi.fn<Send>().mockRejectedValue(new Refusal({ status: 409, type: 'quote-expired' }))
    const first = attempts.start('x', {})
    expect(await submit(first, send, undefined, noWait)).toEqual({ name: 'expired' })
    expect(send).toHaveBeenCalledTimes(1)
    expect(attempts.start('x', {}).key).not.toBe(first.key)
  })

  it('names the rule a refusal gives, without resending', async () => {
    const refusal = new Refusal({ status: 409, type: 'membership-still-active', extensions: { endsAt: '2027-01-10T05:00:00Z' } })
    const send = vi.fn<Send>().mockRejectedValue(refusal)
    expect(await submit(attempts.start('x', {}), send, undefined, noWait)).toEqual({ name: 'refused', refusal })
    expect(send).toHaveBeenCalledTimes(1)
  })
})
