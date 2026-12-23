import type { PersonField } from '@/features/clients/api'
import type { GymOnPage } from '@/gym/api'
import { api } from '@/lib/api'

export type Status = 'ACTIVE' | 'INACTIVE'

export interface Tenant {
  name: string
  email: string | null
  phone: string | null
}

export interface Configuration {
  currency: string
  timezone: string
  enrollmentFee: number
}

export const tenant = async () => (await api<Tenant>('organization', '/tenant')).data
export const updateTenant = (changes: Partial<Tenant>) => api('organization', '/tenant', { method: 'PATCH', body: changes })
export const configuration = async () => (await api<Configuration>('organization', '/configuration')).data
export const updateConfiguration = (changes: Partial<Configuration>) => api('organization', '/configuration', { method: 'PATCH', body: changes })

export interface GymPageSettings {
  published: boolean
  description: string | null
  whatsapp: string | null
  address: string
  preview: GymOnPage
}

export const gymPageSettings = async () => (await api<GymPageSettings>('organization', '/tenant/page')).data
export const updateGymPage = (body: Pick<GymPageSettings, 'published' | 'description' | 'whatsapp'>) => api('organization', '/tenant/page', { method: 'PUT', body })

export interface PaymentMethod {
  paymentMethodId: string
  name: string
  description: string | null
  displayOrder: number
  status: Status
  version: number
  kind: 'STAFF' | 'ONLINE'
}

export async function allPaymentMethods() {
  const { data } = await api<{ items: PaymentMethod[] }>('billing', '/payment-methods')
  return data.items.toSorted((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name, 'es'))
}

const version = (value: string) => `"${value}"`

export const createPaymentMethod = (body: Omit<PaymentMethod, 'paymentMethodId' | 'status' | 'version' | 'kind'>) => api('billing', '/payment-methods', { body })
export const updatePaymentMethod = (id: string, changes: Partial<PaymentMethod>, ifMatch: string) =>
  api('billing', `/payment-methods/${id}`, {
    method: 'PATCH',
    body: changes,
    ifMatch: version(ifMatch),
  })
export const setPaymentMethodActive = (id: string, active: boolean, ifMatch: string) =>
  api('billing', `/payment-methods/${id}/${active ? 'reactivate' : 'deactivate'}`, { method: 'POST', ifMatch: version(ifMatch) })

export interface Position {
  positionId: string
  name: string
  description: string | null
  department: string | null
  status: Status
}

export const positions = async () => (await api<Position[]>('people', '/positions')).data.toSorted((a, b) => a.name.localeCompare(b.name, 'es'))
export const createPosition = (body: Pick<Position, 'name' | 'description' | 'department'>) => api('people', '/positions', { body })
export const updatePosition = (id: string, body: Pick<Position, 'name' | 'description' | 'department'>) => api('people', `/positions/${id}`, { method: 'PATCH', body })
export const setPositionActive = (id: string, active: boolean) =>
  api('people', `/positions/${id}/${active ? 'activate' : 'deactivate'}`, {
    method: 'POST',
  })

export const allPersonFields = async () => (await api<PersonField[]>('people', '/person-fields')).data.toSorted((a, b) => a.displayOrder - b.displayOrder)

export type NewPersonField = Pick<PersonField, 'name' | 'label' | 'type' | 'options' | 'required' | 'visible' | 'editable' | 'displayOrder'>
export type PersonFieldChanges = Pick<PersonField, 'label' | 'required' | 'visible' | 'editable' | 'displayOrder'>

export const createPersonField = (body: NewPersonField) => api('people', '/person-fields', { body })
export const updatePersonField = (id: string, body: PersonFieldChanges) => api('people', `/person-fields/${id}`, { method: 'PATCH', body })
export const setPersonFieldActive = (id: string, active: boolean) =>
  api('people', `/person-fields/${id}/${active ? 'activate' : 'deactivate'}`, {
    method: 'POST',
  })

export type Period = 'MONTHLY' | 'YEARLY'

export interface OfferedPlan {
  id: string
  name: string
  description: string
  monthlyPrice: string
  yearlyPrice: string
  currency: string
  withdrawn?: true
}

export interface Subscription {
  state: 'ACTIVE' | 'CANCELLED'
  plan: { id: string; name: string; description: string }
  period: Period
  price: { amount: string; currency: string }
  since: string
  suspension: 'none' | 'pending' | 'applied'
  offeredPlans: OfferedPlan[]
}

export const getSubscription = () => api<Subscription>('subscription', '/subscription')
export const changeSubscriptionPlan = (planId: string, period: Period) => api('subscription', '/subscription/plan', { method: 'PUT', body: { planId, period } })
export const cancelSubscription = (confirm: boolean) => api('subscription', '/subscription/cancel', { body: { confirm } })
