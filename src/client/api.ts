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

// Scheduling (014): the timetable within the booking horizon, booking and cancelling a place.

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
