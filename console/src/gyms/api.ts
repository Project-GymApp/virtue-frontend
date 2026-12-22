import { Refusal } from '@/lib/problem'
import type { Page } from '@/lib/useMorePages'
import { api } from '../api'
import type { Actor } from '../authors'
import { listPlans } from '../plans/api'

export type Period = 'MONTHLY' | 'YEARLY'
export type Cause = 'OPERATOR' | 'SUBSCRIPTION'
export type GymStatus = 'PROVISIONING' | 'ACTIVE' | 'SUSPENDED'

export interface Gym {
  tenantId: string
  slug: string
  name: string
  status: GymStatus
  createdAt: string
  openCauses: Cause[]
}

export interface GymDetail extends Gym {
  email: string | null
  phone: string | null
  currency: string | null
  timezone: string | null
  suspensions: { cause: Cause; reason: string | null; openedAt: string; openedBy: string | null; closedAt: string | null; closedBy: string | null }[]
}

export interface Summary {
  tenantId: string
  state: 'ACTIVE' | 'CANCELLED'
  plan: { id: string; name: string }
  period: Period
}

export interface Subscription extends Omit<Summary, 'tenantId'> {
  price: { amount: string; currency: string }
  since: string
  /** Whether the gym is closed for a cancelled subscription; `pending` while Organization is being told. */
  suspension: 'applied' | 'pending' | 'none'
  version: number
}

export interface Change {
  kind: 'ACTIVATED' | 'CHANGED' | 'CANCELLED' | 'RESTORED'
  fromPlan: Summary['plan'] | null
  toPlan: Summary['plan'] | null
  fromPeriod: Period | null
  toPeriod: Period | null
  price: Subscription['price'] | null
  actor: Actor
  occurredAt: string
}

export interface Filters {
  text: string
  status?: GymStatus
  planId?: string
}

/** A gym with its subscription: null without one, undefined when that service did not answer. */
export interface GymRow extends Gym {
  subscription?: Summary | null
}

/** `planGyms`: the gyms on the plan being filtered by, asked once for all the pages. */
export interface GymPage extends Page<GymRow> {
  planGyms?: { tenantIds: string[]; truncated: boolean }
}

const gymsOnPlan = async (planId: string, signal?: AbortSignal) =>
  (await api<{ tenantIds: string[]; truncated: boolean }>('subscription', `/plans/${planId}/tenants`, { signal })).data

/** One page: Organization's gyms, with Platform Subscription's plan of each. Null when the filter by plan cannot be applied. */
export async function findGyms({ text, status, planId }: Filters, more?: { cursor: string; planGyms?: GymPage['planGyms'] }, signal?: AbortSignal): Promise<GymPage | null> {
  const onPlan = more?.planGyms ?? (planId ? await gymsOnPlan(planId, signal).catch(() => null) : undefined)
  if (onPlan === null) return null
  const { data } = await api<Page<Gym>>('organization', '/tenants/search', {
    body: { text: text || undefined, status, tenantIds: onPlan?.tenantIds, cursor: more?.cursor, limit: 50 },
    reads: true,
    signal,
  })
  if (data.items.length === 0) return { ...data, planGyms: onPlan }
  const ids = data.items.map((gym) => gym.tenantId).join(',')
  const subscriptions = await api<{ items: Summary[] }>('subscription', `/subscriptions?tenantIds=${ids}`, { signal }).catch(() => null)
  const of = new Map(subscriptions?.data.items.map((subscription) => [subscription.tenantId, subscription]))
  return {
    ...data,
    items: data.items.map((gym) => ({ ...gym, subscription: subscriptions ? (of.get(gym.tenantId) ?? null) : undefined })),
    planGyms: onPlan,
  }
}

const unless404 = (error: unknown) => {
  if (error instanceof Refusal && error.status === 404) return null
  return undefined
}

/** The gym, and what Platform Subscription says of it: `undefined` marks a part that did not answer. */
export async function readGym(id: string) {
  const gym = (await api<GymDetail>('organization', `/tenants/${id}`)).data
  const [subscription, changes, plans] = await Promise.all([
    api<Subscription>('subscription', `/tenants/${id}/subscription`).catch(unless404),
    api<{ items: Change[] }>('subscription', `/tenants/${id}/subscription/changes`).then(({ data }) => data.items, () => undefined),
    listPlans().catch(() => undefined),
  ])
  return { gym, subscription: subscription && { ...subscription.data, etag: subscription.etag ?? '' }, changes, plans }
}

export const suspendGym = (id: string, reason: string) => api<GymDetail>('organization', `/tenants/${id}/suspend`, { body: { reason } })
export const liftSuspension = async (id: string) => (await api<GymDetail>('organization', `/tenants/${id}/reactivate`, { method: 'POST' })).data

type Choice = { planId: string; period: Period }
/** False when the gym already had a subscription, which stays as it was. */
export const attachPlan = async (id: string, choice: Choice) => (await api('subscription', `/tenants/${id}/subscription`, { body: choice })).status === 201
export const movePlan = (id: string, choice: Choice, ifMatch: string) => api('subscription', `/tenants/${id}/subscription/plan`, { method: 'PUT', body: choice, ifMatch })
export const restoreSubscription = (id: string, choice: Choice, ifMatch: string) => api('subscription', `/tenants/${id}/subscription/restore`, { body: choice, ifMatch })
