import { api } from '@/lib/api'
import type { Page } from './api'

export interface Membership {
  membershipId: string
  origin: 'ENROLLMENT' | 'RENEWAL'
  soldAtBranchId: string
  soldByStaffId: string | null
  online: boolean
  plan: { planId: string; name: string }
  finalPrice: number | string
  currency: string
  startsAt: string
  endsAt: string
  status: 'ACTIVE' | 'EXPIRED' | 'ENDED'
  authorizedBranchIds: string[]
}

export interface ClientMemberships {
  enrollment: { enrolledAt: string; branchId: string } | null
  active: Membership | null
  items: Membership[]
}

export interface Charge {
  chargeId: string
  description: string
  amount: number | string
  currency: string
  dueAt: string | null
  status: 'PENDING' | 'PAID' | 'VOIDED'
  overdue: boolean
}

export interface Payment {
  paymentId: string
  paymentMethodName: string
  amount: number | string
  currency: string
  paidAt: string
  receiptNumber: string
  online: boolean
  means: string | null
}

export const clientMemberships = async (clientId: string) =>
  (await api<ClientMemberships>('billing', `/clients/${clientId}/memberships`)).data

export const pendingCharges = async (clientId: string) =>
  (await api<Page<Charge>>('billing', `/clients/${clientId}/charges?status=PENDING`)).data.items

export const recentPayments = async (clientId: string) =>
  (await api<Page<Payment>>('billing', `/clients/${clientId}/payments?limit=10`)).data
