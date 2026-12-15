import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

// The client's own data (013 contracts/client-api.md): every route takes the client from the session.

export interface Membership {
  membershipId: string
  origin: 'ENROLLMENT' | 'RENEWAL'
  plan: { name: string }
  finalPrice: number | string
  currency: string
  startsAt: string
  endsAt: string
  status: 'ACTIVE' | 'EXPIRED' | 'ENDED'
}

export interface MyMembership {
  active: (Membership & { branches: { id: string; name: string | null }[] }) | null
  lastEnded: { planName: string; endedAt: string } | null
}

export interface Charge {
  chargeId: string
  description: string
  amount: number | string
  currency: string
  dueAt: string | null
  overdue: boolean
}

export interface Payment {
  paymentId: string
  paymentMethodName: string
  amount: number | string
  currency: string
  paidAt: string
  receiptNumber: string
}

export interface Profile {
  firstName: string
  lastName: string
  documentType: string
  documentNumber: string
  email: string | null
  phone: string | null
  mainBranchId: string | null
  fields: { label: string; value: string }[]
}

export const myMembership = async () => (await api<MyMembership>('billing', '/me/membership')).data
export const myCharges = async () => (await api<Page<Charge>>('billing', '/me/charges')).data.items
export const myMemberships = async () => (await api<{ items: Membership[] }>('billing', '/me/memberships')).data.items
export const myPayments = async (cursor?: string) =>
  (await api<Page<Payment>>('billing', `/me/payments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)).data
export const myProfile = async () => (await api<Profile>('people', '/me/profile')).data
