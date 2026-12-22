import type { Page } from '@/lib/useMorePages'
import { api } from '../api'
import type { Actor } from '../authors'

export type Step = 'NONE' | 'TENANT_CREATED' | 'OWNER_CREATED' | 'ACCESS_CREATED' | 'SUBSCRIBED' | 'DONE'
export type State = 'PENDING' | 'SETTING_UP' | 'DONE' | 'FAILED' | 'LAPSED'
export type Reason = 'SLUG_TAKEN' | 'INVALID_SETTINGS' | 'REFUSED'

export interface Signup {
  id: string
  state: State
  /** The last one finished. */
  step: Step
  stuck: boolean
  needsAttention: boolean
  slug: string
  gymName: string
  currency: string
  timezone: string
  planId: string
  period: 'MONTHLY' | 'YEARLY'
  attempts: number
  failureReason: Reason | null
  tenantId: string | null
  createdAt: string
  updatedAt: string
  expiresAt: string
  confirmedAt: string | null
  /** Only while the sign-up holds it. */
  owner?: { firstName: string; lastName: string; email: string; documentType: string; documentNumber: string }
}

export interface SignupDetail extends Signup {
  actions: { kind: 'RESUMED'; detail: { step: Step; reason: Reason | null }; actor: Actor; occurredAt: string }[]
}

export const needAttention = async (signal?: AbortSignal) => (await api<{ needAttention: number }>('subscription', '/signups/summary', { signal })).data.needAttention

/** Without a state, those that need attention; `ALL` is every one. */
export async function findSignups(state: State | 'ALL' | undefined, cursor?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: '50', ...(state === undefined ? { attention: 'true' } : state === 'ALL' ? {} : { state }), ...(cursor && { cursor }) })
  return (await api<Page<Signup>>('subscription', `/signups?${query}`, { signal })).data
}

export const getSignup = async (id: string) => (await api<SignupDetail>('subscription', `/signups/${id}`)).data
export const resumeSignup = (id: string) => api('subscription', `/signups/${id}/resume`, { method: 'POST' })
