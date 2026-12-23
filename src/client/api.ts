import { api } from '@/lib/api'
import type { DurationUnit } from '@/lib/duration'
import type { Page } from '@/lib/useMorePages'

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
  online: boolean
  means: string | null
  reference: string | null
}

export interface Figures {
  kind: 'ENROLLMENT' | 'RENEWAL'
  planName: string
  durationValue: number
  durationUnit: DurationUnit
  startsAt: string
  endsAt: string
  basePrice: number
  enrollmentFee: number
  total: number
  currency: string
}

export interface Order extends Omit<Figures, 'startsAt' | 'endsAt'> {
  orderId: string
  planId: string
  branchId: string
  holdsUntil: string
  status: 'OPEN' | 'PAYING' | 'COMPLETING' | 'SOLD' | 'NOT_SOLD' | 'CLOSED'
  closeReason: 'NOT_SOLD_NOW' | 'SOLD_AT_DESK' | null
  lastAttemptEnded: boolean
  payUrl: string | null
}

export const myOrder = async () => (await api<{ order: Order | null }>('billing', '/me/order')).data.order
export const orderFigures = async (planId: string, branchId: string) => (await api<Figures>('billing', `/me/order/figures?${new URLSearchParams({ planId, branchId })}`)).data
export const placeOrder = (body: { planId: string; branchId: string; total: number }) => api('billing', '/me/order', { body })
export const dropOrder = () => api('billing', '/me/order', { method: 'DELETE' })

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

export interface Notice {
  type: 'membership-ends-before-session'
  endDate: string
}

export type Reason = 'full' | 'activity-not-included' | 'already-booked' | 'eligibility-unavailable'

export interface ClassSession {
  sessionId: string
  activityName: string
  branchId: string
  branchName: string | null
  leaderName: string | null
  localDate: string
  startTime: string
  endTime: string
  free: number
  booked: boolean
  canBook: boolean | null
  reason: Reason | null
  notice: Notice | null
}

export interface MyTimetable {
  horizonDays: number
  membership: { endDate: string } | null
  reason?: 'no-active-membership'
  items: ClassSession[]
}

export interface MyBooking {
  bookingId: string
  status: 'ACTIVE' | 'CANCELLED_BY_CLIENT' | 'CANCELLED_BY_GYM'
  activityName: string
  branchName: string | null
  leaderName: string | null
  localDate: string
  startTime: string
  endTime: string
  endedAs: null | 'CLIENT' | 'GYM'
  notice?: Notice | null
}

export const myTimetable = async (branchId?: string) =>
  (await api<MyTimetable>('scheduling', `/me/timetable${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ''}`)).data
export const book = async (sessionId: string) => (await api<{ notice: Notice | null }>('scheduling', '/me/bookings', { body: { sessionId } })).data
export const myBookings = async (scope: 'upcoming' | 'past') => (await api<Page<MyBooking>>('scheduling', `/me/bookings?scope=${scope}`)).data.items
export const cancelBooking = (bookingId: string) => api('scheduling', `/me/bookings/${bookingId}/cancel`, { method: 'POST' })
