import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

// Catalog: plans and promotions. Each record is versioned; its ETag is the If-Match of the next write.

export type DurationUnit = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'

export const UNITS: Record<DurationUnit, readonly [string, string]> = { DAY: ['día', 'días'], WEEK: ['semana', 'semanas'], MONTH: ['mes', 'meses'], YEAR: ['año', 'años'] }

export const duration = (value: number, unit: DurationUnit) => `${value} ${UNITS[unit][value === 1 ? 0 : 1]}`

export interface Plan {
  planId: string
  name: string
  description: string | null
  durationValue: number
  durationUnit: DurationUnit
  basePrice: number
  status: 'ACTIVE' | 'ARCHIVED'
  branchIds: string[]
  /** Activities of Scheduling the plan includes. */
  includedActivityIds: string[]
}

export type PlanFields = Pick<Plan, 'name' | 'description' | 'durationValue' | 'durationUnit' | 'basePrice' | 'branchIds'> & {
  /** Left out when the list could not be shown, so a save never changes it unseen. */
  includedActivityIds?: string[]
}

const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])))
  return search.size > 0 ? `?${search}` : ''
}

export const plans = async (filters: { status?: string; branchId?: string; limit?: number; cursor?: string }) =>
  (await api<Page<Plan>>('catalog', `/plans${query({ ...filters, limit: String(filters.limit ?? 50) })}`)).data
export const getPlan = (id: string) => api<Plan>('catalog', `/plans/${id}`)
export const createPlan = async (body: PlanFields) => (await api<Plan>('catalog', '/plans', { body })).data
export const updatePlan = (id: string, body: PlanFields, ifMatch: string) => api('catalog', `/plans/${id}`, { method: 'PATCH', body, ifMatch })
export const setPlanArchived = (id: string, archived: boolean, ifMatch: string) =>
  api('catalog', `/plans/${id}/${archived ? 'archive' : 'reactivate'}`, { method: 'POST', ifMatch })

export type PromotionState = 'scheduled' | 'running' | 'finished'

export interface Promotion {
  promotionId: string
  name: string
  code: string
  requirement: string | null
  discountType: 'PERCENTAGE' | 'FIXED'
  discountValue: number
  startsAt: string
  endsAt: string
  endedAt: string | null
  state: PromotionState
  planIds: string[]
}

export type PromotionFields = Pick<Promotion, 'name' | 'code' | 'requirement' | 'discountType' | 'discountValue' | 'startsAt' | 'endsAt' | 'planIds'>

export const promotions = async (state: PromotionState, cursor?: string) =>
  (await api<Page<Promotion>>('catalog', `/promotions${query({ state, limit: '50', cursor })}`)).data
export const getPromotion = (id: string) => api<Promotion>('catalog', `/promotions/${id}`)
export const createPromotion = async (body: PromotionFields) => (await api<Promotion>('catalog', '/promotions', { body })).data
export const updatePromotion = (id: string, body: PromotionFields, ifMatch: string) => api('catalog', `/promotions/${id}`, { method: 'PATCH', body, ifMatch })
export const endPromotion = (id: string, ifMatch: string) => api('catalog', `/promotions/${id}/end`, { method: 'POST', ifMatch })
