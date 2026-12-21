import type { OfferedPlan } from '@/site/PlanCard'
import { api } from '../api'
import type { Actor } from '../authors'

export interface Plan extends OfferedPlan {
  id: string
  status: 'OFFERED' | 'WITHDRAWN'
  version: number
  /** Gyms whose active subscription is on it. */
  gyms: number
  updatedAt: string
}

export type Terms = Omit<OfferedPlan, 'name'>

export interface PlanAction {
  kind: 'CREATED' | 'EDITED' | 'WITHDRAWN' | 'OFFERED'
  detail: { before?: Partial<Terms>; after?: Partial<Terms> }
  actor: Actor
  occurredAt: string
}

export const listPlans = async (signal?: AbortSignal) => (await api<{ items: Plan[] }>('subscription', '/plans', { signal })).data.items
export const getPlan = (id: string) => api<Plan>('subscription', `/plans/${id}`)
export const planActions = async (id: string) => (await api<{ items: PlanAction[] }>('subscription', `/plans/${id}/actions`)).data.items
export const createPlan = async (plan: OfferedPlan) => (await api<Plan>('subscription', '/plans', { body: plan })).data
export const editPlan = (id: string, terms: Terms, ifMatch: string) => api('subscription', `/plans/${id}`, { method: 'PATCH', body: terms, ifMatch })
export const setOffered = (id: string, offered: boolean, ifMatch: string) => api('subscription', `/plans/${id}/${offered ? 'offer' : 'withdraw'}`, { method: 'POST', ifMatch })

export const gymsOn = (count: number) => (count === 1 ? '1 gimnasio' : `${count} gimnasios`)
